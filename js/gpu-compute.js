/* Optional WebGPU compute: parallel per-cell luminance + color reduction.
   Falls back to the CPU worker when unavailable or on any device error.
   MEDIA: source texture is the user's photo (device-local). */
export async function gpuSample(bitmap, W, H, cols, rows) {
  if (!navigator.gpu) return null;
  let device;
  try {
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) return null;
    device = await adapter.requestDevice();
  } catch { return null; }
  try {
    const tex = device.createTexture({ size: [W, H], format: 'rgba8unorm',
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
    device.queue.copyExternalImageToTexture({ source: bitmap }, { texture: tex }, [W, H]);
    const n = cols * rows;
    const out = device.createBuffer({ size: n * 4 * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const read = device.createBuffer({ size: n * 4 * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const uni = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(uni, 0, new Uint32Array([cols, rows, W, H]));
    const mod = device.createShaderModule({ code: `
      @group(0)@binding(0) var src: texture_2d<f32>;
      @group(0)@binding(1) var<uniform> U: vec4<u32>;
      @group(0)@binding(2) var<storage,read_write> O: array<vec4<f32>>;
      @compute @workgroup_size(8,8) fn main(@builtin(global_invocation_id) g: vec3<u32>){
        let c=g.x; let r=g.y; if(c>=U.x||r>=U.y){return;}
        let cw=f32(U.z)/f32(U.x); let ch=f32(U.w)/f32(U.y);
        let x0=u32(f32(c)*cw); let x1=max(x0+1u,u32(f32(c+1)*cw));
        let y0=u32(f32(r)*ch); let y1=max(y0+1u,u32(f32(r+1)*ch));
        var acc=vec4<f32>(0.0); var n=0.0;
        for(var y=y0;y<y1;y=y+1u){ for(var x=x0;x<x1;x=x+1u){
          acc=acc+textureLoad(src,vec2<i32>(i32(x),i32(y)),0); n=n+1.0; } }
        acc=acc/max(n,1.0);
        let l=dot(acc.rgb,vec3<f32>(0.299,0.587,0.114))*255.0;
        O[r*U.x+c]=vec4<f32>(l,acc.r*255.0,acc.g*255.0,acc.b*255.0);
      }` });
    const pipe = device.createComputePipeline({ layout: 'auto', compute: { module: mod, entryPoint: 'main' } });
    const bg = device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [
      { binding: 0, resource: tex.createView() }, { binding: 1, resource: { buffer: uni } }, { binding: 2, resource: { buffer: out } }] });
    const enc = device.createCommandEncoder();
    const cp = enc.beginComputePass(); cp.setPipeline(pipe); cp.setBindGroup(0, bg);
    cp.dispatchWorkgroups(Math.ceil(cols / 8), Math.ceil(rows / 8)); cp.end();
    enc.copyBufferToBuffer(out, 0, read, 0, n * 16);
    device.queue.submit([enc.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const f = new Float32Array(read.getMappedRange().slice(0));
    read.unmap();
    const lum = new Float32Array(n), rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { lum[i] = f[i * 4]; rgb[i * 3] = f[i * 4 + 1]; rgb[i * 3 + 1] = f[i * 4 + 2]; rgb[i * 3 + 2] = f[i * 4 + 3]; }
    tex.destroy(); out.destroy(); read.destroy(); uni.destroy(); device.destroy();
    return { lum, rgb };
  } catch { try { device.destroy(); } catch {} return null; }
}