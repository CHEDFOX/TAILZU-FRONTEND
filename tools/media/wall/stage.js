/* THE STAGE. A small film studio for the Wall's cinematic films: words and bots standing in a real space, drawn by one shader.
 *
 * Everything is a flat drawing (a canvas: type, a bot) with a place, a turn and, if wanted, a thickness, so a word is a wall of letters.
 * One or two lights with a size: their shadows are traced through the drawings and are soft where they are far from what throws them,
 * and in haze they become shafts. The floor is matt or wet. Then the lens: focus, glow, grain, a little darkness in the corners.
 * A pure function of what it is told, like everything here: no state between frames.
 *
 *   const st = WK.stage({ size: [1080, 1920], layers: 12, res: 1024 });
 *   const sheet = st.sheet(w, h, (ctx, W, H) => draw...)         a drawing of w x h units; st.redraw(sheet, draw) for one that lives
 *   st.shoot({ cam: { x, y, z, tx, ty, tz, fov, roll, focus, lens }, cards: [{ sheet, x, y, z, yaw, pitch, thick, cast, ink, glow, alpha, fill }],
 *              lights: [{ x, y, z, r, color, power }], floor: { color, wet, rough }, sky: [low, high], fog: [color, density], haze, sun, ... }) -> canvas
 * Units: 1 is about the height of a bot. x to the right, y up, z towards us. A card stands on (x, y) with its middle at x. */
(() => {
  const MAX = 24, V = `#version 300 es
in vec2 p; out vec2 uv; void main(){ uv = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;
  const HEAD = `#version 300 es
precision highp float; precision highp sampler2DArray; in vec2 uv; `;
  const SCENE = `${HEAD}
out vec4 outC;
uniform sampler2DArray T; uniform mat4 M[${MAX}]; uniform vec4 A[${MAX}], B[${MAX}], C[${MAX}]; uniform vec3 INK[${MAX}]; uniform vec4 UVR[${MAX}], UVS[${MAX}]; uniform int N;
uniform vec3 ro, cx, cy, cz; uniform vec2 jit; uniform float tanF, aspect;
uniform vec4 LP[2]; uniform vec3 LC[2]; uniform int NL; uniform vec3 floorC, skyLo, skyHi, fogC, amb; uniform vec4 FL; /* wet, rough, fog density, haze */ uniform vec4 SUN; /* dir, size */ uniform vec3 sunC; uniform float seed, WT, starK; uniform int STEPS;
float CONE = 0.; uniform float WFADE; float hash(vec2 q){ vec3 p3 = fract(vec3(q.xyx)*.1031); p3 += dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
// A: w, h, thick, cast   B: layer, shadow layer, alpha, glow   C: fill, two-sided light, blur of the drawing, units per texel
float cov(int i, vec2 q, float lod){ vec2 u = q/A[i].xy; if(any(lessThan(u,vec2(-.0)))||any(greaterThan(u,vec2(1.)))) return 0.; return textureLod(T, vec3(UVR[i].xy+vec2(u.x,1.-u.y)*UVR[i].zw, B[i].x), lod).a; }
/** The same for a reflection: five looks instead of one, or a strong blur shows the squares it is made of. */
float soft(int i, vec2 q, float px){ float l = max(log2(max(px/C[i].w,1.))-.6,0.), e = px*.42; return cov(i,q,l)*.28+.18*(cov(i,q+vec2(e,e),l)+cov(i,q+vec2(-e,e),l)+cov(i,q+vec2(e,-e),l)+cov(i,q-vec2(e,e),l)); }
float shade(int i, vec2 q, float lod){ vec2 u = q/A[i].xy; if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.)))) return 0.; return textureLod(T, vec3(UVS[i].xy+vec2(u.x,1.-u.y)*UVS[i].zw, B[i].y), lod).a; }
bool slab(vec3 o, vec3 d, vec3 s, out float a, out float b){ vec3 k = 1./(abs(d)+1e-6)*sign(d+1e-9), t0 = -o*k, t1 = (s-o)*k, lo = min(t0,t1), hi = max(t0,t1); a = max(max(lo.x,lo.y),lo.z); b = min(min(hi.x,hi.y),hi.z); return b > max(a,0.); }
/** How much of light l reaches p: every drawing in between takes its part, blurred by how far it is from p. */
float lit(vec3 p, int l, int skip){
  vec3 d = LP[l].xyz-p; float D = length(d), T1 = 1.; 
  for(int i=0;i<N;i++){ if(A[i].w<=0.||i==skip) continue; vec3 o = (M[i]*vec4(p,1.)).xyz, e = (M[i]*vec4(d,0.)).xyz; if(abs(e.z)<1e-4) continue;
    float t = (A[i].z*.5-o.z)/e.z; if(t*D<=.004||t>=.9995) continue; vec2 q = o.xy+e.xy*t; float pen = LP[l].w*t/(1.-t)*1.6, m = pen*.5; if(q.x<-m||q.y<-m||q.x>A[i].x+m||q.y>A[i].y+m) continue;
    float s, lod = log2(max(pen/C[i].w*.5,1.)); lod = min(lod, 7.);
    if(A[i].z>0.&&B[i].x==B[i].y){ vec2 k = e.xy/e.z*A[i].z/6.; float l2 = clamp(log2(max(length(k)/C[i].w*.9,1.)),lod,6.); s = 0.; for(int j=-3;j<=3;j++) s = max(s,shade(i,q+k*float(j),l2)); s = smoothstep(.0,.8,s); } else s = shade(i,q,lod);
    T1 *= 1.-s*A[i].w*B[i].z; if(T1<.004) return 0.; }
  return T1; }
vec3 sky(vec3 d){ float k = clamp(d.y*1.6,0.,1.); vec3 c = mix(skyLo,skyHi,pow(k,.55)); float s = max(dot(d,SUN.xyz),0.); if(SUN.w>0.){ float a = acos(min(s,1.)); c += sunC*(smoothstep(SUN.w*1.02,SUN.w*.98,a)*1.0+.22*exp(-a*5.)+.12*exp(-a*1.6)); }
  if(starK>0.&&d.y>.0){ vec2 g = d.xy/max(.2,-d.z)*90.; vec2 f = floor(g); float h = hash(f); if(h>.93){ vec2 c0 = vec2(hash(f+7.),hash(f+13.))*.6+.2; c += starK*smoothstep(.09,.0,length(fract(g)-c0))*(h-.93)*14.*smoothstep(0.,.15,d.y); } } return c; }
/** What a card shows at q, seen from its front or its side. */
vec3 face(int i, vec2 q, vec3 p, vec3 n, bool side, vec3 rd){
  vec2 u = clamp(q/A[i].xy,0.,1.); vec4 tx = textureLod(T, vec3(UVR[i].xy+vec2(u.x,1.-u.y)*UVR[i].zw, B[i].x), max(C[i].z,0.)); vec3 base = INK[i].x>=0. ? INK[i] : tx.a>.02 ? pow(tx.rgb/tx.a,vec3(2.2))*-INK[i].x : vec3(0.);
  if(C[i].x<0.) return base*B[i].w; vec3 c = base*amb*(.6+.4*n.y)*(1.+C[i].x*4.); for(int l=0;l<NL;l++){ vec3 d = LP[l].xyz-p; float D2 = dot(d,d), nl = dot(n,d)/sqrt(D2); float k = max(nl,0.); if(C[i].y>0.) k = max(k, C[i].y*(.35+.65*abs(nl)));
    if(k>0.) c += base*LC[l]*k/D2*lit(p+n*.004,l,i); } 
  return c + base*B[i].w; }
struct Hit{ float t; int i; float a; vec2 q; vec3 n; bool side; };
bool next(vec3 o0, vec3 d0, float tmin, float tmax, out Hit h){ h.t = tmax; h.i = -1; 
  for(int i=0;i<N;i++){ if(B[i].z<=.003) continue; vec3 o = (M[i]*vec4(o0,1.)).xyz, d = (M[i]*vec4(d0,0.)).xyz;
    if(A[i].z<=0.){ if(abs(d.z)<1e-5) continue; float t = -o.z/d.z; if(t<=tmin||t>=h.t) continue; vec2 q = o.xy+d.xy*t; if(q.x<0.||q.y<0.||q.x>A[i].x||q.y>A[i].y) continue; float px = t*(tanF*2./1920.+CONE); if(CONE>0.&&C[i].z<-1.5) continue; float a = CONE>0. ? soft(i,q,px) : cov(i,q,max(C[i].z,log2(max(px/C[i].w,1.)))); if(C[i].z<0.&&CONE<=0.&&px<C[i].w) a = clamp((a-.5)*C[i].w/px+.5,0.,1.); if(a>(C[i].x<0.&&B[i].w>2.?.0008:.01)){ h.t=t; h.i=i; h.a=a; h.q=q; h.n=vec3(0,0,sign(-d.z)); h.side=false; } continue; }
    float a, b; if(!slab(o,d,vec3(A[i].xy,A[i].z),a,b)||a>=h.t||b<=tmin) continue; float a0 = max(a,tmin); vec3 s = o+d*a0; if(CONE>0.&&C[i].z<-1.5) continue; float px = a0*(tanF*2./1920.+CONE); bool front = abs(s.z-A[i].z)<1e-3||abs(s.z)<1e-3; float lod = log2(max(px/C[i].w,1.));
    if(front){ float c = CONE>0. ? soft(i,s.xy,px) : cov(i,s.xy,lod); if(C[i].z<0.&&CONE<=0.&&px<C[i].w) c = clamp((c-.5)*C[i].w/px+.5,0.,1.); if(c>.01&&a0>tmin){ h.t=a0; h.i=i; h.a=c; h.q=s.xy; h.n=vec3(0,0,s.z>A[i].z*.5?1.:-1.); h.side=false; if(c>.985) continue; } }
    if(CONE>0.) continue; // inside a letter there is nothing to mirror: its walls would give the soft edge a hard one
    float dt = (b-a0)/18., t = a0+dt*.3; for(int k=0;k<18;k++){ if(t>=h.t+dt&&h.i!=i) break; vec3 r = o+d*t; if(cov(i,r.xy,lod)>.45){ float x0 = t-dt, x1 = t; for(int j=0;j<5;j++){ float m = .5*(x0+x1); if(cov(i,(o+d*m).xy,lod)>.45) x1 = m; else x0 = m; } x1 = max(x1,a0+1e-3);
        if(x1<h.t&&x1>tmin){ r = o+d*x1; float e = max(C[i].w*3.,.01); vec2 g = vec2(cov(i,r.xy+vec2(e,0),1.5)-cov(i,r.xy-vec2(e,0),1.5), cov(i,r.xy+vec2(0,e),1.5)-cov(i,r.xy-vec2(0,e),1.5)); if(!(h.i==i&&h.a>.55)){ h.t=x1; h.i=i; h.a=1.; h.q=r.xy; h.n=normalize(vec3(-g,1e-4)); h.side=true; } } break; } t += dt; } }
  return h.i>=0; }
vec3 toW(int i, vec3 n){ return normalize(transpose(mat3(M[i]))*n); }
vec3 ground(vec3 p){ vec3 c = floorC*amb; for(int l=0;l<NL;l++){ vec3 d = LP[l].xyz-p; float D2 = dot(d,d), k = max(d.y,0.)/sqrt(D2); if(k>0.) c += floorC*LC[l]*k/D2*lit(p,l,-1); } return c; }
uniform float FOG0; vec3 fog(vec3 c, float t){ return mix(fogC,c,exp(-max(t-FOG0,0.)*FL.z)); }
/** The light that glowing cards give to the floor under them and to what is near. */
vec3 trace(vec3 o, vec3 d, float px, out float dist, bool deep){
  vec3 col = vec3(0.); float T0 = 1., tmin = .01; dist = 400.; float tf = d.y<-1e-4 ? -o.y/d.y : 1e9, tmax = min(tf,400.); bool first = true; Hit h;
  for(int k=0;k<(deep?5:3);k++){ if(!next(o,d,tmin,tmax,h)) break; vec3 p = o+d*h.t, n = toW(h.i,h.n); float a = h.a*B[h.i].z; if(first&&a>.5){ dist = h.t; first = false; } col += T0*a*fog(face(h.i,h.q,p,n,h.side,d),h.t); T0 *= 1.-a; tmin = h.t+.002; if(T0<.01) return col; }
  if(first) dist = min(tmax,400.);
  if(tf<400.){ vec3 p = o+d*tf, c = ground(p); if(deep&&FL.x>0.){ vec3 r = reflect(d,vec3(0,1,0)); float fr = FL.x*(.12+.88*pow(1.-max(-d.y,0.),4.)); float dd; CONE = FL.y; vec3 rf = trace2(p+vec3(0,.002,0),r,dd); c += rf*fr; CONE = 0.; } col += T0*fog(c,tf); }
  else col += T0*sky(d); return col; }
void main(){
  vec2 s = (uv*2.-1.+jit)*vec2(aspect,1.)*tanF; vec3 rd = normalize(cz+cx*s.x+cy*s.y); float dist; vec3 c = trace(ro,rd,0.,dist,true); outC = vec4(min(c,vec3(24.)), dist*dot(rd,cz))*WT;
}`;
  // reflections need the same walk without reflections of their own: the shader has no recursion, so the text is written twice
  const TRACE2 = (src) => { const a = src.indexOf("vec3 trace(vec3 o"), b = src.indexOf("void main()"), t = src.slice(a, b), one = t.replace("vec3 trace(", "vec3 trace2(").replace(", float px,", ",").replace(", bool deep)", ")").replace("(deep?5:3)", "3").replace("h.side,d),h.t);", "h.side,d),h.t)*exp(-h.t*WFADE);").replace("T0*sky(d);", "T0*sky(d)*exp(-400.*WFADE);").replace(/if\(deep&&FL\.x>0\.\)\{.*?CONE = 0\.; \}/s, ""); return src.slice(0, a) + one + src.slice(a); };
  const HAZE = SCENE.replace(/void main\(\)\{[\s\S]*$/, `
void main(){ vec2 s = (uv*2.-1.)*vec2(aspect,1.)*tanF; vec3 rd = normalize(cz+cx*s.x+cy*s.y); Hit h; float tf = rd.y<-1e-4 ? -ro.y/rd.y : 1e9, t1 = min(tf,60.); float tmin = .01; for(int k=0;k<3;k++){ if(!next(ro,rd,tmin,t1,h)) break; if(h.a*B[h.i].z>.5){ t1 = h.t; break; } tmin = h.t+.002; }
  float n = float(STEPS), dt = t1/n, j = hash(gl_FragCoord.xy+seed*7.); vec3 c = vec3(0.); for(int k=0;k<STEPS;k++){ float t = (float(k)+j)*dt; vec3 p = ro+rd*t; for(int l=0;l<NL;l++){ vec3 d = LP[l].xyz-p; float D2 = dot(d,d)+1.2, g = dot(rd,d)/sqrt(D2), ph = .18+.82*pow(max(g,0.),5.); c += LC[l]*ph/D2*lit(p,l,-1)*dt*exp(-t*FL.z)*exp(-p.y*.08); } }
  outC = vec4(c*FL.w,t1); }`);
  const BLUR = `${HEAD} uniform sampler2D S; uniform vec2 d; out vec4 o; void main(){ vec4 c = vec4(0.); float w = 0.; for(int i=-6;i<=6;i++){ float g = exp(-float(i*i)/14.); c += textureLod(S,uv+d*float(i),0.)*g; w += g; } o = c/w; }`;
  const HBLUR = `${HEAD} uniform sampler2D S; uniform vec2 d; out vec4 o; void main(){ vec4 m = textureLod(S,uv,0.), c = vec4(0.); float w = 0.; for(int i=-4;i<=4;i++){ vec4 s = textureLod(S,uv+d*float(i),0.); float g = exp(-float(i*i)/8.)*exp(-abs(s.a-m.a)/(m.a*.04+.05)); c += s*g; w += g; } o = vec4((c/w).rgb,m.a); }`;
  const DOWN = `${HEAD} uniform sampler2D S; uniform float thr; out vec4 o; void main(){ vec2 e = .5/vec2(textureSize(S,0))*2.; vec3 c = vec3(0.); for(int i=0;i<4;i++){ vec2 q = vec2(i&1,i>>1)*2.-1.; c += textureLod(S,uv+q*e*.5,0.).rgb; } c *= .25; float l = max(c.r,max(c.g,c.b)); o = vec4(c*smoothstep(thr,thr+.5,l),1.); }`;
  const LENS = `${HEAD} uniform sampler2D S, HZ; uniform vec4 F; /* focus, lens, max radius (share of height), aspect */ uniform float seed; out vec4 o;
float coc(float z){ return clamp(abs(1./F.x-1./max(z,.05))*F.y,0.,F.z); }
void main(){ vec4 c0 = textureLod(S,uv,0.); float r0 = coc(c0.a); vec3 c = c0.rgb; float w = 1.; 
  if(F.y>0.){ const int N = 56; for(int i=0;i<N;i++){ float k = sqrt((float(i)+.5)/float(N)), a = float(i)*2.39996+seed; vec2 q = vec2(cos(a),sin(a))*k*F.z; vec4 s = textureLod(S,uv+q*vec2(1./F.w,1.),0.); float r = coc(s.a); if(s.a>c0.a) r = min(r,r0*1.6+.0006); float m = smoothstep(k*F.z-.0015,k*F.z+.0015,r); m *= (F.z*F.z)/(max(r,.001)*max(r,.001)+F.z*F.z*.02)*.06; c += s.rgb*m; w += m; } }
  vec3 hz = vec3(0.); float hw = 0.; vec2 e = 1./vec2(textureSize(HZ,0)); for(int i=0;i<9;i++){ vec4 s = textureLod(HZ,uv+vec2(i%3-1,i/3-1)*e*.8,0.); float g = exp(-abs(min(s.a,60.)-min(c0.a,60.))/(min(c0.a,60.)*.05+.05))+1e-4; hz += s.rgb*g; hw += g; } o = vec4(c/w+hz/hw,1.); }`;
  const PRINT = `${HEAD} uniform sampler2D S, G1, G2, G3; uniform vec4 P; /* exposure, glow, grain, vignette */ uniform vec3 tint; uniform float seed, fade; out vec4 o; float hash(vec2 q){ vec3 p3 = fract(vec3(q.xyx)*.1031); p3 += dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
void main(){ vec3 c = textureLod(S,uv,0.).rgb + P.y*(textureLod(G1,uv,0.).rgb*.5+textureLod(G2,uv,0.).rgb*.35+textureLod(G3,uv,0.).rgb*.3); vec2 v = uv-.5; c *= P.x*(1.-P.w*dot(v,v)*1.6); c *= tint; c = max(c,0.); c = c*(1.+c*.16)/(1.+c*.62+c*c*.10)*1.32; c = pow(clamp(c,0.,1.),vec3(1./2.2));
  float g = hash(floor(gl_FragCoord.xy/1.5)+seed*91.7)+hash(floor(gl_FragCoord.yx/1.5)+seed*47.3)-1.; float l = dot(c,vec3(.33)); c += g*P.z*(.35+.65*(1.-abs(l*2.-1.))); o = vec4(c*fade,1.); }`;
  const inv = (c) => { // world to card: standing on (x, y), its middle at x, turned about its foot
    const cy = Math.cos(c.yaw ?? 0), sy = Math.sin(c.yaw ?? 0), cp = Math.cos(c.pitch ?? 0), sp = Math.sin(c.pitch ?? 0), cr = Math.cos(c.roll ?? 0), sr = Math.sin(c.roll ?? 0);
    // R = Ry(yaw) * Rx(pitch) * Rz(roll); rows of R^T are its columns
    const R = [[cy * cr + sy * sp * sr, -cy * sr + sy * sp * cr, sy * cp], [cp * sr, cp * cr, -sp], [-sy * cr + cy * sp * sr, sy * sr + cy * sp * cr, cy * cp]], P = [c.x ?? 0, c.y ?? 0, c.z ?? 0], off = [c.w * (c.ax ?? 0.5), c.h * (c.ay ?? 0), (c.thick ?? 0) / 2], m = new Float32Array(16);
    for (let r = 0; r < 3; r++) { let t = 0; for (let k = 0; k < 3; k++) { m[k * 4 + r] = R[k][r]; t -= R[k][r] * P[k]; } m[12 + r] = t + off[r]; } m[15] = 1; return m;
  };
  const hex = (c) => (Array.isArray(c) ? c : [1, 3, 5].map((i) => Math.pow(parseInt(c.slice(i, i + 2), 16) / 255, 2.2)));
  WK.stage = ({ size: [W, H], layers = 12, res = 1024 }) => {
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const g = cv.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true, alpha: false }); if (!g) throw new Error("stage: no WebGL2"); if (!g.getExtension("EXT_color_buffer_float") ) throw new Error("stage: no float targets"); g.getExtension("OES_texture_float_linear");
    const sh = (k, s) => { const o = g.createShader(k); g.shaderSource(o, s); g.compileShader(o); if (!g.getShaderParameter(o, g.COMPILE_STATUS)) throw new Error("stage: " + g.getShaderInfoLog(o).slice(0, 700)); return o; };
    const prog = (f) => { const p = g.createProgram(); g.attachShader(p, sh(g.VERTEX_SHADER, V)); g.attachShader(p, sh(g.FRAGMENT_SHADER, f)); g.bindAttribLocation(p, 0, "p"); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error("stage: " + g.getProgramInfoLog(p)); const u = {}; return { p, u: (n) => (n in u ? u[n] : (u[n] = g.getUniformLocation(p, n))) }; };
    const P = { scene: prog(TRACE2(SCENE)), haze: prog(HAZE.replace("vec3 trace(vec3 o", "vec3 trace_(vec3 o").replace(/vec3 trace_\([\s\S]*?(?=void main)/, "")), blur: prog(BLUR), hblur: prog(HBLUR), down: prog(DOWN), lens: prog(LENS), print: prog(PRINT) };
    const quad = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, quad); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    const tex = g.createTexture(); g.bindTexture(g.TEXTURE_2D_ARRAY, tex); g.texStorage3D(g.TEXTURE_2D_ARRAY, Math.floor(Math.log2(res)) + 1, g.RGBA8, res, res, layers); g.texParameteri(g.TEXTURE_2D_ARRAY, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D_ARRAY, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D_ARRAY, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D_ARRAY, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    const target = (w, h) => { const t = g.createTexture(), f = g.createFramebuffer(); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA16F, w, h, 0, g.RGBA, g.HALF_FLOAT, null); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); return { t, f, w, h }; };
    const q = (k) => [Math.max(2, Math.round(W / k)), Math.max(2, Math.round(H / k))], Tt = { scene: target(W, H), hz: target(...q(3)), hz2: target(...q(3)), lens: target(W, H), a1: target(...q(4)), b1: target(...q(4)), a2: target(...q(12)), b2: target(...q(12)), a3: target(...q(36)), b3: target(...q(36)) };
    const pass = (pr, to) => { g.useProgram(pr.p); g.bindFramebuffer(g.FRAMEBUFFER, to ? to.f : null); g.viewport(0, 0, to ? to.w : W, to ? to.h : H); }, go = () => g.drawArrays(g.TRIANGLES, 0, 3), bind = (pr, n, i, t) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t.t); g.uniform1i(pr.u(n), i); };
    let used = 0, dirty = false; const scratch = document.createElement("canvas"); scratch.width = scratch.height = res; const sx = scratch.getContext("2d", { willReadFrequently: false });
    const st = {
      canvas: cv,
      /** Where a card has to stand to be seen flat on the screen with its left top at (X, Y) of 1080 x 1920, one unit of its sheet to a pixel, `d` away. */
      air(c, sheet, X, Y, d, o = {}) {
        const f = [c.tx - c.x, c.ty - c.y, c.tz - c.z], l = Math.hypot(...f), [a, b, e] = f.map((v) => v / l), h = Math.hypot(a, e), cx = [-e / h, 0, a / h], cy = [-a * b / h, h, -e * b / h], U = 2 * d * Math.tan(c.fov * Math.PI / 360) / 1920, p = (X - 540) * U, q = (960 - Y) * U, s = o.scale ?? 1;
        return { sheet, x: c.x + a * d + cx[0] * p + cy[0] * q, y: c.y + b * d + cy[1] * q, z: c.z + e * d + cx[2] * p + cy[2] * q, w: sheet.w * U * s, h: sheet.h * U * s, ax: 0, ay: 1, yaw: Math.atan2(-a, -e), pitch: Math.asin(b), cast: 0, fill: -1, glow: 1, ...o };
      },
      /** A drawing of w x h units on a layer of its own. `pad` units of air round it, so that a soft shadow has an edge to be soft in. */
      sheet(w, h, draw, o = {}) { if (used >= layers) throw new Error("stage: no layer left"); const s = { layer: used++, w, h, k: Math.min(res / w, res / h) }; s.uv = [0, 0, w * s.k / res, h * s.k / res]; if (draw) st.redraw(s, draw); return s; },
      redraw(s, draw) { sx.setTransform(1, 0, 0, 1, 0, 0); sx.globalAlpha = 1; sx.clearRect(0, 0, res, res); sx.save(); sx.scale(s.k, s.k); draw(sx, s.w, s.h); sx.restore(); g.bindTexture(g.TEXTURE_2D_ARRAY, tex); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texSubImage3D(g.TEXTURE_2D_ARRAY, 0, 0, 0, s.layer, res, res, 1, g.RGBA, g.UNSIGNED_BYTE, scratch); dirty = true; return s; },
      /** One picture. `o` may be a function of k (0..1, the time the shutter is open): then `samples` moments are laid over each other. */
      shoot(o, { samples = 4 } = {}) {
        if (dirty) { g.bindTexture(g.TEXTURE_2D_ARRAY, tex); g.generateMipmap(g.TEXTURE_2D_ARRAY); dirty = false; }
        const at = typeof o === "function" ? o : () => o, J = [[0.125, 0.375], [-0.375, 0.125], [0.375, -0.125], [-0.125, -0.375], [0.31, 0.44], [-0.44, 0.31], [0.44, -0.31], [-0.31, -0.44]];
        g.bindFramebuffer(g.FRAMEBUFFER, Tt.scene.f); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE); for (let i = 0; i < samples; i++) one(at(i / samples), P.scene, Tt.scene, ...(samples > 1 ? J[i % 8] : [0, 0]), 1 / samples); g.disable(g.BLEND);
        return develop(at(0.5));
      },
    };
    function one(o, prg, to, jx, jy, wt) {
        const c = o.cam, sub = (a, b) => a.map((v, i) => v - b[i]), nrm = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], ro = [c.x, c.y, c.z], cz = nrm(sub([c.tx ?? c.x, c.ty ?? c.y, c.tz ?? c.z - 1], ro)); let cx = nrm(crs(cz, [0, 1, 0])), cy = crs(cx, cz); const R = c.roll ?? 0, a = cx.map((v, i) => v * Math.cos(R) + cy[i] * Math.sin(R)), b = cy.map((v, i) => v * Math.cos(R) - cx[i] * Math.sin(R)); cx = a; cy = b;
        const cards = (o.cards ?? []).filter((d) => (d.alpha ?? 1) > 0.003), tanF = Math.tan((c.fov ?? 40) * Math.PI / 360), L = o.lights ?? [], F = o.floor ?? {}, sun = o.sun; if (cards.length > MAX) throw new Error("stage: too many cards");
        const world = (pr) => {
          g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D_ARRAY, tex); g.uniform1i(pr.u("T"), 0); g.uniform1i(pr.u("N"), cards.length);
          cards.forEach((d, i) => { const s = d.sheet, sd = d.shadow ?? s, w = d.w ?? s.w, h = d.h ?? s.h; g.uniformMatrix4fv(pr.u(`M[${i}]`), false, inv({ ...d, w, h })); g.uniform4f(pr.u(`A[${i}]`), w, h, d.thick ?? 0, d.cast ?? 1); g.uniform4f(pr.u(`B[${i}]`), s.layer, sd.layer, d.alpha ?? 1, d.glow ?? 0); g.uniform4f(pr.u(`C[${i}]`), d.fill ?? 0, d.thin ?? 0, d.mirror === false ? -2 : d.crisp ? -1 : d.soft ?? 0, w / (s.w * s.k)); g.uniform3fv(pr.u(`INK[${i}]`), d.ink ? hex(d.ink) : [-(d.gain ?? 1), 0, 0]); g.uniform4fv(pr.u(`UVR[${i}]`), s.uv); g.uniform4fv(pr.u(`UVS[${i}]`), sd.uv); });
          g.uniform3fv(pr.u("ro"), ro); g.uniform3fv(pr.u("cx"), cx); g.uniform3fv(pr.u("cy"), cy); g.uniform3fv(pr.u("cz"), cz); g.uniform1f(pr.u("tanF"), tanF); g.uniform1f(pr.u("aspect"), W / H); g.uniform2f(pr.u("jit"), (jx * 2) / W, (jy * 2) / H); g.uniform1f(pr.u("WT"), wt); g.uniform1i(pr.u("NL"), L.length);
          L.forEach((l, i) => { g.uniform4f(pr.u(`LP[${i}]`), l.x, l.y, l.z, l.r ?? 0.3); g.uniform3fv(pr.u(`LC[${i}]`), hex(l.color ?? "#FFFFFF").map((v) => v * (l.power ?? 1))); });
          g.uniform3fv(pr.u("floorC"), hex(F.color ?? "#FFFFFF")); g.uniform4f(pr.u("FL"), F.wet ?? 0, F.rough ?? 0.05, o.fog?.[1] ?? 0, o.haze ?? 0); g.uniform3fv(pr.u("skyLo"), hex(o.sky?.[0] ?? "#FFFFFF")); g.uniform3fv(pr.u("skyHi"), hex(o.sky?.[1] ?? "#FFFFFF")); g.uniform3fv(pr.u("fogC"), hex(o.fog?.[0] ?? o.sky?.[0] ?? "#FFFFFF")); g.uniform3fv(pr.u("amb"), hex(o.ambient ?? [0.2, 0.2, 0.2]));
          g.uniform4f(pr.u("SUN"), ...(sun ? [...nrm(sun.dir), sun.size ?? 0.03] : [0, 1, 0, 0])); g.uniform3fv(pr.u("sunC"), sun ? hex(sun.color ?? "#FFFFFF").map((v) => v * (sun.power ?? 1)) : [0, 0, 0]); g.uniform1f(pr.u("seed"), o.seed ?? 0); g.uniform1f(pr.u("starK"), o.stars ?? 0); g.uniform1i(pr.u("STEPS"), o.steps ?? 40); g.uniform1f(pr.u("FOG0"), o.fog?.[2] ?? 0); g.uniform1f(pr.u("WFADE"), F.fade ?? 0);
        };
        pass(prg, to); world(prg); go();
    }
    function develop(o) {
        const c = o.cam;
        if (o.haze) { one(o, P.haze, Tt.hz, 0, 0, 1); for (const [f, t, d] of [[Tt.hz, Tt.hz2, [1 / Tt.hz.w, 0]], [Tt.hz2, Tt.hz, [0, 1 / Tt.hz.h]]]) { pass(P.hblur, t); bind(P.hblur, "S", 0, f); g.uniform2fv(P.hblur.u("d"), d); go(); } } else { g.bindFramebuffer(g.FRAMEBUFFER, Tt.hz.f); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT); }
        pass(P.lens, Tt.lens); bind(P.lens, "S", 0, Tt.scene); bind(P.lens, "HZ", 1, Tt.hz); g.uniform4f(P.lens.u("F"), c.focus ?? 10, c.lens ?? 0, c.maxBlur ?? 0.02, W / H); g.uniform1f(P.lens.u("seed"), (o.seed ?? 0) * 6.28); go();
        let src = Tt.lens; for (const [x, y] of [[Tt.a1, Tt.b1], [Tt.a2, Tt.b2], [Tt.a3, Tt.b3]]) { pass(P.down, x); bind(P.down, "S", 0, src); g.uniform1f(P.down.u("thr"), src === Tt.lens ? (o.glowFrom ?? 0.9) : -1); go(); for (const [f, t, d] of [[x, y, [1 / x.w, 0]], [y, x, [0, 1 / x.h]]]) { pass(P.blur, t); bind(P.blur, "S", 0, f); g.uniform2fv(P.blur.u("d"), d); go(); } src = x; }
        pass(P.print, null); bind(P.print, "S", 0, Tt.lens); bind(P.print, "G1", 1, Tt.a1); bind(P.print, "G2", 2, Tt.a2); bind(P.print, "G3", 3, Tt.a3); g.uniform4f(P.print.u("P"), o.exposure ?? 1, o.glow ?? 0.3, o.grain ?? 0.03, o.vignette ?? 0.35); g.uniform3fv(P.print.u("tint"), o.tint ?? [1, 1, 1]); g.uniform1f(P.print.u("seed"), o.seed ?? 0); g.uniform1f(P.print.u("fade"), o.fade ?? 1); go();
        return cv;
    }
    return st;
  };
})();
