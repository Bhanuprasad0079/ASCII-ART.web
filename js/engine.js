/* ASCII Studio renderer — GPU instanced glyphs (WebGL2 / WebGL1), CPU 2D fallback.
   Camera reproduces the original build: materialize → hold → cinematic zoom to subject → breathing.
   MEDIA: glyph atlas generated at runtime; instance data supplied by app. */
"use strict";
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const sss = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const hash01 = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

const VS = `precision highp float;
attribute vec2 a_quad;attribute vec4 a_cell;attribute float a_region;attribute vec4 a_meta;attribute vec2 a_eye;attribute vec3 a_color;attribute vec3 a_seed;
uniform vec2 u_cell,u_view,u_wind,u_cVel,u_cLag,u_gaze,u_atlasInv,u_pan,u_center;
uniform vec4 u_cursor,u_orbit;uniform vec4 u_rip[8];uniform int u_ripN;
uniform float u_time,u_phase1,u_rows,u_srcH,u_hair,u_windAmp,u_flick,u_blink,u_shim,u_sat,u_colMode,u_atlasCols,u_rampLen,u_hMode,u_hRad,u_hForce,u_swirl,u_ripAmp,u_hGlow,u_turb,u_scale,u_offX,u_offY,u_fit,u_fov,u_glyph;
uniform vec3 u_tint;uniform float u_lid[9];
varying vec2 v_uv;varying vec3 v_col;varying float v_a;
float ss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*(3.-2.*t);}
float sss(float a,float b,float x){float t=clamp((x-a)/(b-a),0.,1.);return t*t*t*(t*(t*6.-15.)+10.);}
float remap(float g){return floor(g/18.*(u_rampLen-1.)+.5);}
void main(){float reg=a_region;float glyph=a_cell.z,lum=a_cell.w,alpha=1.;vec2 pos;bool alive=true;
float hf=ss(u_phase1*.12,u_phase1*1.08,u_time),lr=ss(u_phase1-1.2,u_phase1+1.2,u_time),it=ss(u_phase1*.5,u_phase1*1.04,u_time);
if(reg>8.5){float ph=a_meta.x,pe=a_meta.y,dx=a_meta.z,dy=a_meta.w;float cy=mod(u_time+ph,pe)/pe;float rp=ss(u_phase1*.64,u_phase1+1.2,u_time);
if(cy>.68||u_time<u_phase1*.64)alive=false;float p=cy/.68,arc=sin(p*3.14159265),a2=arc*arc;
pos=a_cell.xy+vec2(dx*a2*u_wind.x*u_windAmp+sin(p*6.2831853*a_eye.x+ph)*5.5*arc,dy*a2+cos(p*6.2831853+ph)*4.5*arc);
lum=(92.+78.*arc)*rp;if(lum<22.)alive=false;}
else if(reg>7.5){float sp=a_meta.x,am=a_meta.y,fq=a_meta.z,ph=a_meta.w;float py=mod(a_cell.y+u_time*sp,u_srcH+140.)-70.;
float fr=clamp(u_time/(u_phase1-.25)*u_srcH,0.,u_srcH);float ah=py-fr;float fd=ss(0.,.45,u_time)*(1.-ss(u_phase1-.9,u_phase1+.2,u_time));
lum=a_cell.w*fd*(1.-ss(15.,110.,ah));if(u_time>u_phase1+.35||ah>110.||py<-30.||lum<22.)alive=false;pos=vec2(a_cell.x+sin(u_time*fq+ph)*am,py);}
else{pos=(a_cell.xy+.5)*u_cell;float rf=a_cell.y/max(1.,u_rows-1.);float cw=sin(a_cell.x*.075+a_cell.y*.04)*.14+(a_seed.x-.5)*.24;
float lk=clamp(u_phase1*(.116+rf*.81)+cw,.35,u_phase1-.06);float fd=.58+a_seed.y*.68;float spn=max(.02,lk-fd);
float fy=-(115.+a_seed.z*225.+(1.-rf)*55.);float dx=(a_seed.x-.5)*56.;float hold=a_seed.z>.76?(.14+(a_seed.z-.76)*.72):0.;
if(u_time<spn)alive=false;
if(u_time<lk){float p=clamp((u_time-spn)/(lk-spn),0.,1.);
if(hold>0.&&p>1.-hold){float hp=(p-(1.-hold))/hold;float he=1.-sss(0.,1.,hp);pos+=vec2(sin(u_time*9.5+a_seed.x*20.)*3.8*he,cos(u_time*7.5+a_seed.y*20.)*3.2*he-5.5*he);alpha=.72+.28*hp;}
else{float fp=hold>0.?p/(1.-hold):p;float iv=1.-fp;float fe=iv*iv*iv;pos+=vec2(dx*fe+sin(fp*6.2831853+a_seed.x*6.28)*5.*iv,fy*fe);alpha=ss(0.,.22,fp)*(.45+.55*fp);}
if(p<.82){float gs=mod(floor(u_time*14.+a_seed.y*10.),10.);glyph=min(18.,max(1.,floor(1.+(gs/10.)*max(2.,glyph)+.5)));}
lum=max(lum,150.)*alpha;}else{float sn=u_time-lk;if(sn<.42){float g=1.-sn/.42;lum=min(255.,lum+g*g*65.);}}
float br=u_time*1.15;float fY=sin(br-.55)*.28*lr,fX=sin(u_time*.42)*.16*lr;
if(reg<1.5){float hw=a_meta.x*hf*u_hair;float hs=a_meta.y,hz=a_meta.z,by=pos.y;float sp=hs*.78+a_seed.x*.35;vec2 wv=vec2(0.);float cr=0.;
if(hz<.5){float w1=sin(by*.022-u_time*1.45+sp);wv=vec2(w1*3.6*hw*u_wind.x*u_windAmp,cos(by*.022-u_time*1.45+sp)*1.2*hw);cr=w1;}
else if(hz<1.5){float w1=sin(by*.0175-u_time*1.85+sp),w2=sin(by*.036-u_time*2.95+sp*1.65),w3=sin(by*.0105-u_time*1.02+hs*.42);
wv=vec2((w1*9.8+w2*3.6+w3*5.8*u_wind.x*u_windAmp+u_wind.y*u_windAmp*3.2)*hw,(cos(by*.0175-u_time*1.85+sp)*2.5+w2*1.1)*hw);cr=.65*w1+.35*w2;}
else if(hz<2.5){float w1=sin(by*.0195-u_time*1.62+sp+1.9),w2=sin(by*.039-u_time*2.68+sp*1.4);
wv=vec2((w1*7.2+w2*2.9+u_wind.y*u_windAmp*2.4)*hw*u_wind.x*u_windAmp,cos(by*.0195-u_time*1.62+sp+1.9)*2.1*hw);cr=.65*w1+.35*w2;}
else{float dir=hz<3.5?-1.:1.;float w1=sin(by*.027-u_time*2.28+sp*1.25+dir*.9),w2=cos(by*.048-u_time*3.35+a_seed.y*6.28);
wv=vec2((w1*6.6+w2*2.6)*hw*u_wind.x*u_windAmp,cos(by*.027-u_time*2.28+sp)*2.4*hw);cr=.6*w1+.4*w2;}
pos+=wv;if(u_time>=lk&&glyph>0.){lum=clamp(lum+cr*26.*hw,28.,255.);glyph=clamp(glyph+floor(cr*1.65*hw+.5),1.,18.);}}
else if(reg>2.5&&reg<4.5){pos+=vec2(fX,fY);if(u_time>=lk){float u=a_eye.x,v=a_eye.y,b=u_blink;float lt=-1.06+b*1.76,lb=1.06-b*.18;
float dome=cos(u*1.25)*34.+sin((v+.55)*1.25)*24.;float cre=ss(-.35,-1.,v)*36.;float ll=clamp(154.+dome-cre+(a_seed.x-.5)*14.,68.,212.);float shim=0.,ls=0.;
if(v<lt-.19){lum=ll;ls=1.;}else if(b>.05&&v<=lt+.18){float ed=abs(v-lt)/.185;lum=8.+ed*ed*42.;}
else if(b>.18&&v>lb){lum=clamp(ll*.9,58.,185.);ls=1.;}
else{float gx=u_gaze.x,gy=u_gaze.y;float dR=length(vec2((u+.05)/.42,(v+.04)/.66));float dN=length(vec2((u+.05-gx)/.42,(v+.04-gy)/.66));
float dI=(1.-ss(.55,1.15,dN))-(1.-ss(.55,1.15,dR));lum-=dI*128.;if(dI<-.08)lum=max(lum,138.+(-dI)*58.);
float dC=length(vec2((u+.05-gx-.18)/.25,(v+.04-gy+.22)/.36));float ca=(1.-ss(0.,1.,dC))*(1.-b);shim=ca*(.72+.28*u_shim);lum+=ca*(64.+28.*u_shim);
if(b>.05)lum*=1.-(1.-ss(.18,.56,v-lt))*.35*b;lum=clamp(lum,0.,255.);}
if(lum<14.)glyph=0.;else if(ls>.5){int li=int(clamp(floor((lum-48.)/172.*8.),0.,8.));glyph=u_lid[li];}
else glyph=clamp(floor(pow(lum/255.,.92)*18.),1.,18.);lum+=shim*40.;}}
else if(reg<2.5||(reg>4.5&&reg<5.5))pos+=vec2(fX,fY);
else if(reg>5.5&&reg<6.5)pos+=vec2(fX*.55,sin(br-.35)*.44*lr);
else pos+=vec2(0.,sin(br)*.72*lr);
if(u_time>=lk&&glyph>0.&&!(reg>2.5&&reg<5.5)){float fl=sin(u_time*(1.8+a_seed.x*2.9)+a_seed.y*62.8);float hw=lum>155.?1.:.42;
lum=clamp(lum+fl*11.*hw*u_flick,22.,255.);if(a_seed.z>.86&&lum>135.&&fl>.82)glyph=clamp(glyph+(a_seed.x>.5?1.:-1.),1.,18.);}
if(it>.01&&u_time>=lk){float resp=reg<1.5?1.72:(reg>2.5&&reg<5.5)?.24:reg<2.5?.42:.92;vec2 before=pos;float glint=0.;
if(u_cursor.z>.5&&u_hMode<2.5){vec2 d=pos-u_cLag;float dist=length(d);
if(dist<u_hRad&&dist>.001){float fall=1.-dist/u_hRad;float sf=fall*fall*(3.-2.*fall);vec2 n=d/dist;float base=11.*sf*resp*it*u_hForce;vec2 push;
if(u_hMode<.5)push=n*base;else if(u_hMode<1.5)push=-n*base*.8;else push=vec2(-n.y,n.x)*base*1.2;
push+=vec2(-n.y,n.x)*base*u_swirl;pos+=push;if(reg<1.5&&u_cursor.w>12.)pos+=u_cVel*sf*.52*a_meta.x*it*.018*u_hForce;glint+=sf*28.*resp*u_hGlow;}}
for(int k=0;k<8;k++){if(k>=u_ripN)break;vec4 rp=u_rip[k];vec2 d=pos-rp.xy;float dist=length(d);float band=abs(dist-rp.z);
if(band<26.&&dist>1.){float w=cos(band/26.*1.5707963);float env=rp.w*w*w*u_ripAmp;pos+=(d/dist)*8.6*env*resp*it;glint+=env*34.*u_hGlow;}}
vec2 off=pos-before;float mag=length(off);float maxD=reg<1.5?34.:(reg<5.5?7.5:20.);if(mag>maxD)pos=before+off*(maxD/mag);
if(glint>.5&&glyph>0.)lum=clamp(lum+glint,0.,255.);}
if(u_turb>0.&&alive)pos+=vec2(sin(u_time*3.1+a_seed.x*40.+pos.y*.05),cos(u_time*2.7+a_seed.y*40.+pos.x*.05))*u_turb;}
if(!alive||lum<16.||glyph<.5){gl_Position=vec4(2.,2.,2.,1.);v_a=0.;v_col=vec3(0.);v_uv=vec2(0.);return;}
/* camera: scale + offset supplied by JS (centered contain / cover + cinematic zoom) */
vec2 screen=vec2(u_offX,u_offY)+pos*u_scale;
float fs=max(4.,u_cell.y*u_scale*1.13*u_glyph);
if(screen.x<-60.||screen.x>u_view.x+60.||screen.y<-60.||screen.y>u_view.y+60.){gl_Position=vec4(2.,2.,2.,1.);v_a=0.;v_col=vec3(0.);v_uv=vec2(0.);return;}
float g=remap(glyph);v_uv=(vec2(mod(g,u_atlasCols),floor(g/u_atlasCols))+(a_quad+.5))*u_atlasInv;
vec3 n=a_color/max(max(a_color.r,a_color.g),max(a_color.b,.004));n=clamp(1.+(n-1.)*u_sat,0.,1.);
v_col=mix(u_tint,n,u_colMode)*(lum/255.);v_a=alpha;
vec2 q=(screen+a_quad*vec2(fs*.62,fs))/u_view*2.-1.;gl_Position=vec4(q.x,-q.y,0.,1.);}`;
const FS = `precision mediump float;varying vec2 v_uv;varying vec3 v_col;varying float v_a;uniform sampler2D u_atlas;
void main(){float a=texture2D(u_atlas,v_uv).a*v_a;gl_FragColor=vec4(v_col*a,a);}`;
const VQ = `precision highp float;attribute vec2 a_quad;varying vec2 v_uv;void main(){v_uv=a_quad*.5+.5;gl_Position=vec4(a_quad,0.,1.);}`;
const FB = `precision mediump float;varying vec2 v_uv;uniform sampler2D u_tex;void main(){vec3 c=texture2D(u_tex,v_uv).rgb;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.5,.8,l),1.);}`;
const FL = `precision mediump float;varying vec2 v_uv;uniform sampler2D u_tex;uniform vec2 u_dir;void main(){vec3 c=texture2D(u_tex,v_uv).rgb*.227027;
c+=texture2D(u_tex,v_uv+u_dir*1.3846).rgb*.3162162;c+=texture2D(u_tex,v_uv-u_dir*1.3846).rgb*.3162162;
c+=texture2D(u_tex,v_uv+u_dir*3.2308).rgb*.0702703;c+=texture2D(u_tex,v_uv-u_dir*3.2308).rgb*.0702703;gl_FragColor=vec4(c,1.);}`;
const FC = `precision mediump float;varying vec2 v_uv;uniform sampler2D u_scene,u_bloom;uniform float u_bloomAmt,u_time,u_mode;uniform vec2 u_res;uniform vec4 u_fx1,u_fx2;uniform float u_pulse;
vec3 hueShift(vec3 c,float a){vec3 k=vec3(.57735);float ca=cos(a);return c*ca+cross(k,c)*sin(a)+k*dot(k,c)*(1.-ca);}
void main(){vec2 uv=v_uv;
if(u_fx2.x>0.)uv+=vec2(sin(uv.y*22.+u_time*1.3),cos(uv.x*18.+u_time*1.1))*(u_fx2.x/u_res);
vec3 bg=vec3(0.);if(u_mode>.5){vec2 d=uv-vec2(.5,.45);bg=vec3(.012,.014,.02)*max(1.-dot(d,d)*1.5,0.);}
if(u_mode>1.5){float t=u_time*.05;float a=sin(uv.x*3.+t)*sin(uv.y*2.2-t*.7);float b=sin(uv.x*2.1-t*.6+1.7)*sin(uv.y*3.4+t*.4);
bg+=vec3(0.,.028,.04)*max(a,0.)*.5+vec3(.03,.006,.028)*max(b,0.)*.5;}
vec3 scene;
if(u_fx1.x>0.){vec2 o=vec2(u_fx1.x/u_res.x,0.);scene=vec3(texture2D(u_scene,uv+o).r,texture2D(u_scene,uv).g,texture2D(u_scene,uv-o).b);}
else scene=texture2D(u_scene,uv).rgb;
if(u_fx2.w>0.)scene+=texture2D(u_scene,(uv-.5)*1.03+.5).rgb*u_fx2.w;
vec3 col=bg+scene+texture2D(u_bloom,uv).rgb*u_bloomAmt;
if(u_fx2.y>0.)col=hueShift(col,u_time*u_fx2.y*.6);
col*=1.+sin(u_time*1.15)*u_pulse;
if(u_fx1.y>0.)col*=1.-u_fx1.y*.45*(.5+.5*sin(uv.y*u_res.y*3.14159));
float vd=length(uv-.5);col*=1.-u_fx1.z*smoothstep(.35,.85,vd);
float g=fract(sin(dot(uv*u_res,vec2(12.9898,78.233)))*43758.5453);col+=(g-.5)*u_fx1.w;
gl_FragColor=vec4(col,1.);}`;

class Engine {
  constructor(canvas) {
    this.cv = canvas;
    this.mode = "none";
    this.n = 0;
    this.panX = 0;
    this.panY = 0;
    this.userZoom = 1;
    this.yaw = 0;
    this.pitch = 0;
    this._init();
  }
  _init() {
    const o = {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    };
    let gl = this.cv.getContext("webgl2", o);
    this.is2 = !!gl;
    if (!gl) gl = this.cv.getContext("webgl", o);
    this.ext = null;
    if (gl && !this.is2) {
      this.ext = gl.getExtension("ANGLE_instanced_arrays");
      if (!this.ext) gl = null;
    }
    this.gl = gl;
    if (!gl) {
      this.mode = "cpu";
      return;
    }
    this.mode = this.is2 ? "webgl2" : "webgl";
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    this.gpuName = dbg
      ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
      : this.mode;
    this.setDiv = this.is2
      ? (i, d) => gl.vertexAttribDivisor(i, d)
      : (i, d) => this.ext.vertexAttribDivisorANGLE(i, d);
    this.drawI = this.is2
      ? (m, f, c, n) => gl.drawArraysInstanced(m, f, c, n)
      : (m, f, c, n) => this.ext.drawArraysInstancedANGLE(m, f, c, n);
    const sh = (t, s) => {
      const x = gl.createShader(t);
      gl.shaderSource(x, s);
      gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS))
        throw new Error(gl.getShaderInfoLog(x));
      return x;
    };
    const pr = (v, f) => {
      const p = gl.createProgram();
      gl.attachShader(p, sh(gl.VERTEX_SHADER, v));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS))
        throw new Error(gl.getProgramInfoLog(p));
      return p;
    };
    this.pM = pr(VS, FS);
    this.pB = pr(VQ, FB);
    this.pL = pr(VQ, FL);
    this.pC = pr(VQ, FC);
    const L = (p, n) => gl.getUniformLocation(p, n);
    this.U = {};
    [
      "u_cell",
      "u_view",
      "u_wind",
      "u_cVel",
      "u_cLag",
      "u_gaze",
      "u_atlasInv",
      "u_pan",
      "u_center",
      "u_cursor",
      "u_orbit",
      "u_rip[0]",
      "u_ripN",
      "u_time",
      "u_phase1",
      "u_rows",
      "u_srcH",
      "u_hair",
      "u_windAmp",
      "u_flick",
      "u_blink",
      "u_shim",
      "u_sat",
      "u_colMode",
      "u_atlasCols",
      "u_rampLen",
      "u_hMode",
      "u_hRad",
      "u_hForce",
      "u_swirl",
      "u_ripAmp",
      "u_hGlow",
      "u_turb",
      "u_scale",
      "u_offX",
      "u_offY",
      "u_fit",
      "u_fov",
      "u_glyph",
      "u_tint",
      "u_lid[0]",
      "u_atlas",
    ].forEach((n) => (this.U[n] = L(this.pM, n)));
    this.UB = { tex: L(this.pB, "u_tex") };
    this.UL = { tex: L(this.pL, "u_tex"), dir: L(this.pL, "u_dir") };
    this.UC = {
      scene: L(this.pC, "u_scene"),
      bloom: L(this.pC, "u_bloom"),
      amt: L(this.pC, "u_bloomAmt"),
      time: L(this.pC, "u_time"),
      mode: L(this.pC, "u_mode"),
      res: L(this.pC, "u_res"),
      fx1: L(this.pC, "u_fx1"),
      fx2: L(this.pC, "u_fx2"),
      pulse: L(this.pC, "u_pulse"),
    };
    this.A = {
      quad: gl.getAttribLocation(this.pM, "a_quad"),
      cell: gl.getAttribLocation(this.pM, "a_cell"),
      region: gl.getAttribLocation(this.pM, "a_region"),
      meta: gl.getAttribLocation(this.pM, "a_meta"),
      eye: gl.getAttribLocation(this.pM, "a_eye"),
      color: gl.getAttribLocation(this.pM, "a_color"),
      seed: gl.getAttribLocation(this.pM, "a_seed"),
      qB: gl.getAttribLocation(this.pB, "a_quad"),
      qL: gl.getAttribLocation(this.pL, "a_quad"),
      qC: gl.getAttribLocation(this.pC, "a_quad"),
    };
    this.quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]),
      gl.STATIC_DRAW,
    );
    this.fsBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fsBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    this.instBuf = null;
    this.atlas = null;
    this.scene = null;
    this.bA = null;
    this.bB = null;
    this.rip = new Float32Array(32);
    this.lid = new Float32Array([4, 6, 7, 8, 9, 12, 13, 14, 15]);
    gl.disable(gl.DEPTH_TEST);
    this.cv.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.lost = true;
    });
    this.cv.addEventListener("webglcontextrestored", () => {
      this.lost = false;
      this._init();
      if (this._data) this.setData(this._data);
      if (this.onresize) this.onresize();
    });
  }
  setAtlas(cv) {
    const gl = this.gl;
    if (!gl) return;
    if (this.atlas) gl.deleteTexture(this.atlas);
    this.atlas = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR,
    );
    gl.generateMipmap(gl.TEXTURE_2D);
    this.atlasCols = 16;
    this.atlasRows = 2;
  }
  setData(d) {
    this._data = d;
    this.data = d;
    const gl = this.gl;
    if (!gl) {
      this._cpu = d;
      return;
    }
    const cells = d.cells,
      N = cells.length,
      DUST = 110,
      STRAY = 36;
    const arr = new Float32Array((N + DUST + STRAY) * 17);
    let o = 0;
    const push = (
      x,
      y,
      g,
      l,
      r,
      m0,
      m1,
      m2,
      m3,
      eu,
      ev,
      cr,
      cg,
      cb,
      s0,
      s1,
      s2,
    ) => {
      arr[o++] = x;
      arr[o++] = y;
      arr[o++] = g;
      arr[o++] = l;
      arr[o++] = r;
      arr[o++] = m0;
      arr[o++] = m1;
      arr[o++] = m2;
      arr[o++] = m3;
      arr[o++] = eu;
      arr[o++] = ev;
      arr[o++] = cr;
      arr[o++] = cg;
      arr[o++] = cb;
      arr[o++] = s0;
      arr[o++] = s1;
      arr[o++] = s2;
    };
    const edge = [];
    for (let i = 0; i < N; i++) {
      const c = cells[i];
      const r1 = hash01(i * 1.13 + c[1] * 7.3 + c[0] * 3.1),
        r2 = hash01(i * 2.71 + c[0] * 11.9 + c[1] * 1.7),
        r3 = hash01(i * 4.37 + c[1] * 5.9 + c[0] * 13.3);
      const hc = c.length >= 13;
      push(
        c[0],
        c[1],
        c[2],
        c[3],
        c[4],
        c[5] / 100,
        c[6],
        c[7],
        0,
        c[8] / 100,
        c[9] / 100,
        hc ? c[10] / 255 : 1,
        hc ? c[11] / 255 : 1,
        hc ? c[12] / 255 : 1,
        r1,
        r2,
        r3,
      );
      if (c[4] === 1 && c[8] === 1) edge.push(i);
    }
    for (let k = 0; k < DUST; k++)
      push(
        hash01(k * 9.1) * d.srcW,
        -hash01(k * 5.7) * 380,
        1 + Math.floor(hash01(k * 17.3) * 5),
        75 + Math.floor(hash01(k * 19.1) * 115),
        8,
        90 + hash01(k * 3.3) * 155,
        3 + hash01(k * 7.9) * 8,
        1.2 + hash01(k * 2.1) * 1.8,
        hash01(k * 13.7) * 6.283,
        0,
        0,
        1,
        1,
        1,
        hash01(k * 1.3),
        hash01(k * 2.7),
        hash01(k * 4.1),
      );
    for (let k = 0; k < STRAY && edge.length; k++) {
      const hi = edge[Math.floor(hash01(k * 11.7 + 3.1) * edge.length)],
        hc = cells[hi],
        hcol = hc.length >= 13;
      push(
        (hc[0] + 0.5) * (d.srcW / d.cols),
        (hc[1] + 0.5) * (d.srcH / d.rows),
        1 + Math.floor(hash01(k * 19.3) * 6),
        0,
        9,
        hash01(k * 6.3 + 1.9) * 14,
        4.8 + hash01(k * 8.9) * 4.4,
        (hash01(k * 4.7) - 0.5) * 60,
        -8 + hash01(k * 15.1) * 34,
        1.4 + hash01(k * 3.9) * 1.6,
        0,
        hcol ? hc[10] / 255 : 1,
        hcol ? hc[11] / 255 : 1,
        hcol ? hc[12] / 255 : 1,
        hash01(k * 1.1),
        hash01(k * 2.3),
        hash01(k * 3.7),
      );
    }
    this.n = o / 17;
    if (this.instBuf) gl.deleteBuffer(this.instBuf);
    this.instBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
  }
  resize(vw, vh, scale) {
    this.vw = vw;
    this.vh = vh;
    this.scale = scale;
    const gl = this.gl;
    if (!gl) {
      this.cv.width = vw;
      this.cv.height = vh;
      return;
    }
    this.cv.width = Math.max(2, Math.round(vw * scale));
    this.cv.height = Math.max(2, Math.round(vh * scale));
    this.cv.style.width = vw + "px";
    this.cv.style.height = vh + "px";
    const mk = (w, h) => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        w,
        h,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const f = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        t,
        0,
      );
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return { t, f, w, h };
    };
    const del = (f) => {
      if (!f) return;
      gl.deleteTexture(f.t);
      gl.deleteFramebuffer(f.f);
    };
    del(this.scene);
    del(this.bA);
    del(this.bB);
    this.scene = mk(this.cv.width, this.cv.height);
    this.bA = mk(
      Math.max(1, this.cv.width >> 2),
      Math.max(1, this.cv.height >> 2),
    );
    this.bB = mk(this.bA.w, this.bA.h);
  }
  _bindInst() {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instBuf);
    const sp = [
      [this.A.cell, 4, 0],
      [this.A.region, 1, 16],
      [this.A.meta, 4, 20],
      [this.A.eye, 2, 36],
      [this.A.color, 3, 44],
      [this.A.seed, 3, 56],
    ];
    for (const [l, s, off] of sp) {
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, s, gl.FLOAT, false, 68, off);
      this.setDiv(l, 1);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.enableVertexAttribArray(this.A.quad);
    gl.vertexAttribPointer(this.A.quad, 2, gl.FLOAT, false, 0, 0);
    this.setDiv(this.A.quad, 0);
  }
  _bindFS(l) {
    const gl = this.gl;
    for (const x of [
      this.A.cell,
      this.A.region,
      this.A.meta,
      this.A.eye,
      this.A.color,
      this.A.seed,
    ])
      if (x >= 0) gl.disableVertexAttribArray(x);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.fsBuf);
    gl.enableVertexAttribArray(l);
    gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    this.setDiv(l, 0);
  }
  /* camera: centered contain (or cover) + cinematic zoom to subject, like original build */
  camera(t, S) {
    const d = this.data,
      W = d.srcW,
      H = d.srcH,
      vw = this.vw,
      vh = this.vh;
    const contain = Math.min(vw / W, vh / H),
      cover = Math.max(vw / W, vh / H);
    const base = (S.cover ? cover : contain) * this.userZoom;
    const P1 = S.assemble,
      RE = P1 + S.revealHold,
      ZE = RE + Math.max(0.1, S.zoomIn);
    let zp;
    if (t <= RE) zp = 0;
    else if (t <= ZE) zp = sss(RE, ZE, t);
    else if (S.zoomOut <= 0) zp = 1;
    else {
      const tt = t - ZE,
        h = 8,
        o = Math.max(0.1, S.zoomOut);
      if (!S.loop) zp = tt < h ? 1 : 1 - sss(h, h + o, tt);
      else {
        const w = 6,
          zi = Math.max(0.1, S.zoomIn),
          per = h + o + w + zi,
          ct = tt % per;
        zp =
          ct < h
            ? 1
            : ct < h + o
              ? 1 - sss(h, h + o, ct)
              : ct < h + o + w
                ? 0
                : sss(h + o + w, per, ct);
      }
    }
    const fx = d.face ? d.face.cx * W : W / 2,
      fy = d.face ? d.face.cy * H : H * 0.42;
    const scale =
      base *
      (1 + (S.zoomAmt - 1) * zp) *
      (1 + ss(ZE, ZE + 2.5, t) * Math.sin((t - ZE) * 0.34) * 0.02);
    const bOX = (vw - W * base) / 2 + this.panX,
      bOY = (vh - H * base) / 2 + this.panY;
    const fOX = vw * 0.5 - fx * scale + this.panX,
      fOY = vh * 0.46 - fy * scale + this.panY;
    return { scale, offX: lerp(bOX, fOX, zp), offY: lerp(bOY, fOY, zp) };
  }
  render(t, S, cursor, rips, eye) {
    const gl = this.gl;
    if (!gl || this.lost) {
      this._cpuRender(S);
      return;
    }
    const d = this.data;
    if (!d) return;
    const cam = this.camera(t, S);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.scene.f);
    gl.viewport(0, 0, this.scene.w, this.scene.h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.pM);
    const gust =
      0.72 +
      0.28 * Math.sin(t * 0.41) +
      0.18 * Math.sin(t * 0.73 + 1.4) +
      0.12 * Math.cos(t * 0.19 - 0.8);
    const cross = Math.sin(t * 0.33 + 0.6) * 0.55 + Math.cos(t * 0.58) * 0.3;
    const th = S.themes[S.theme];
    gl.uniform2f(this.U.u_cell, d.srcW / d.cols, d.srcH / d.rows);
    gl.uniform2f(this.U.u_view, this.vw, this.vh);
    gl.uniform2f(this.U.u_wind, gust, cross);
    gl.uniform2f(this.U.u_cVel, cursor.vx, cursor.vy);
    gl.uniform2f(this.U.u_cLag, cursor.lagX, cursor.lagY);
    gl.uniform2f(this.U.u_gaze, eye.gx, eye.gy);
    gl.uniform2f(this.U.u_atlasInv, 1 / this.atlasCols, 1 / this.atlasRows);
    gl.uniform2f(this.U.u_pan, this.panX, this.panY);
    gl.uniform2f(this.U.u_center, d.srcW / 2, d.srcH / 2);
    gl.uniform4f(
      this.U.u_cursor,
      cursor.px,
      cursor.py,
      cursor.active ? 1 : 0,
      cursor.speed,
    );
    gl.uniform4f(this.U.u_orbit, this.yaw, this.pitch, this.userZoom, S.depth);
    this.rip.fill(0);
    for (let i = 0; i < rips.length; i++) {
      const r = rips[i];
      this.rip[i * 4] = r.x;
      this.rip[i * 4 + 1] = r.y;
      this.rip[i * 4 + 2] = r.r;
      this.rip[i * 4 + 3] = (1 - r.age / r.life) * r.s;
    }
    gl.uniform4fv(this.U["u_rip[0]"], this.rip);
    gl.uniform1i(this.U.u_ripN, rips.length);
    gl.uniform1f(this.U.u_time, t);
    gl.uniform1f(this.U.u_phase1, S.assemble);
    gl.uniform1f(this.U.u_rows, d.rows);
    gl.uniform1f(this.U.u_srcH, d.srcH);
    gl.uniform1f(this.U.u_hair, S.hair);
    gl.uniform1f(this.U.u_windAmp, S.wind);
    gl.uniform1f(this.U.u_flick, S.flicker);
    gl.uniform1f(this.U.u_blink, eye.blink);
    gl.uniform1f(this.U.u_shim, eye.shimmer);
    gl.uniform1f(this.U.u_sat, S.saturation);
    gl.uniform1f(this.U.u_colMode, th.mode);
    gl.uniform1f(this.U.u_atlasCols, this.atlasCols);
    gl.uniform1f(this.U.u_rampLen, d.ramp.length);
    gl.uniform1f(this.U.u_hMode, S.hoverModes[S.hoverMode]);
    gl.uniform1f(this.U.u_hRad, S.hoverRadius);
    gl.uniform1f(this.U.u_hForce, S.hoverForce);
    gl.uniform1f(this.U.u_swirl, S.hoverSwirl);
    gl.uniform1f(this.U.u_ripAmp, S.ripple);
    gl.uniform1f(this.U.u_hGlow, S.hoverGlow);
    gl.uniform1f(this.U.u_turb, S.turbulence);
    gl.uniform1f(this.U.u_scale, cam.scale);
    gl.uniform1f(this.U.u_offX, cam.offX);
    gl.uniform1f(this.U.u_offY, cam.offY);
    gl.uniform1f(this.U.u_fit, 1);
    gl.uniform1f(this.U.u_fov, S.fov);
    gl.uniform1f(this.U.u_glyph, S.glyphScale);
    gl.uniform3f(this.U.u_tint, th.tint[0], th.tint[1], th.tint[2]);
    gl.uniform1fv(this.U["u_lid[0]"], this.lid);
    gl.uniform1i(this.U.u_atlas, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    this._bindInst();
    this.drawI(gl.TRIANGLE_STRIP, 0, 4, this.n);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bA.f);
    gl.viewport(0, 0, this.bA.w, this.bA.h);
    gl.useProgram(this.pB);
    gl.uniform1i(this.UB.tex, 0);
    gl.bindTexture(gl.TEXTURE_2D, this.scene.t);
    this._bindFS(this.A.qB);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(this.pL);
    gl.uniform1i(this.UL.tex, 0);
    this._bindFS(this.A.qL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bB.f);
    gl.viewport(0, 0, this.bB.w, this.bB.h);
    gl.bindTexture(gl.TEXTURE_2D, this.bA.t);
    gl.uniform2f(this.UL.dir, S.bloomRadius / this.bA.w, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bA.f);
    gl.bindTexture(gl.TEXTURE_2D, this.bB.t);
    gl.uniform2f(this.UL.dir, 0, S.bloomRadius / this.bB.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.cv.width, this.cv.height);
    gl.useProgram(this.pC);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.scene.t);
    gl.uniform1i(this.UC.scene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.bA.t);
    gl.uniform1i(this.UC.bloom, 1);
    gl.uniform1f(this.UC.amt, S.bloom);
    gl.uniform1f(this.UC.time, t);
    gl.uniform1f(
      this.UC.mode,
      S.backdrop === "aurora" ? 2 : S.backdrop === "vignette" ? 1 : 0,
    );
    gl.uniform2f(this.UC.res, this.cv.width, this.cv.height);
    gl.uniform4f(this.UC.fx1, S.aberration, S.scanlines, S.vignette, S.grain);
    gl.uniform4f(this.UC.fx2, S.warp, S.hue, S.turbulence, S.echo);
    gl.uniform1f(this.UC.pulse, S.pulse);
    this._bindFS(this.A.qC);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0);
  }
  _cpuRender(S) {
    const d = this._cpu || this.data;
    if (!d) return;
    const c = this.cv.getContext("2d");
    if (!c) return;
    const w = this.cv.width,
      h = this.cv.height,
      sc = Math.min(w / d.srcW, h / d.srcH);
    c.fillStyle = "#000";
    c.fillRect(0, 0, w, h);
    c.font = `${(d.srcH / d.rows) * sc * 1.1}px monospace`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const th = S.themes[S.theme];
    for (const cell of d.cells) {
      if (cell[2] <= 0) continue;
      const l = cell[3] / 255;
      const r = th.mode && cell.length >= 13 ? cell[10] / 255 : th.tint[0],
        g = th.mode && cell.length >= 13 ? cell[11] / 255 : th.tint[1],
        b = th.mode && cell.length >= 13 ? cell[12] / 255 : th.tint[2];
      c.fillStyle = `rgb(${(r * l * 255) | 0},${(g * l * 255) | 0},${(b * l * 255) | 0})`;
      c.fillText(
        d.ramp[cell[2]],
        (cell[0] + 0.5) * (d.srcW / d.cols) * sc + (w - d.srcW * sc) / 2,
        (cell[1] + 0.5) * (d.srcH / d.rows) * sc + (h - d.srcH * sc) / 2,
      );
    }
  }
  dispose() {
    const gl = this.gl;
    if (!gl) return;
    const del = (f) => {
      if (!f) return;
      gl.deleteTexture(f.t);
      gl.deleteFramebuffer(f.f);
    };
    del(this.scene);
    del(this.bA);
    del(this.bB);
    if (this.instBuf) gl.deleteBuffer(this.instBuf);
    if (this.atlas) gl.deleteTexture(this.atlas);
    this.scene = this.bA = this.bB = this.instBuf = this.atlas = null;
  }
}
