(() => {
  'use strict';

  const vertexSource = `attribute vec2 aPosition;
void main() { gl_Position = vec4(aPosition, 0., 1.); }`;

  const fragmentSource = `
precision highp float;
uniform vec2 resolution;
uniform float seconds;
uniform int tapCount;
uniform vec3 tapEvents[3];
uniform sampler2D photo;
uniform bool hasPhoto;
uniform vec2 photoCrop;
vec3 imageAt(vec2 screen) { return texture2D(photo,clamp((screen-.5)*photoCrop+.5,.001,.999)).rgb; }

float sq(float x) { return x*x; }
float bell(float x) { return exp(-x*x); }
float hash(vec2 p) { return fract(sin(dot(p,vec2(41.31,289.73)))*39715.31); }
float noise(vec2 p) {
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}

// A low band of warm evening sky is reflected between cooler cloud banks.
vec3 sky(vec3 ray) {
  float h=clamp(ray.y,-.6,1.);
  float x=ray.x;
  float evening=smoothstep(.0,.8,-ray.z);
  float glow=bell((x+.23)*2.3)*bell((h-.26)*2.5)*evening;
  float veil=noise(vec2(x*2.2,h*7.0))*.6+noise(vec2(x*5.7,h*14.0))*.3+noise(vec2(x*11.,h*29.))*.1;
  float cloud=smoothstep(.32,.76,veil+.09*sin(h*29.+x*3.));
  vec3 c=mix(vec3(.32,.37,.49),vec3(.09,.17,.31),smoothstep(-.05,.94,h));
  c=mix(c,vec3(.62,.51,.49),glow*.84);
  c=mix(c,vec3(.17,.24,.36),cloud*(.24+.33*glow));
  float slit=bell((h-.33-.034*x-.032*sin(7.*x))/.072)*bell((x+.22)/.39)*evening;
  c+=vec3(.52,.32,.105)*slit*(.35+.65*(1.-cloud));
  float sun=bell((x+.23)/.064)*bell((h-.32)/.042)*evening;
  c+=vec3(.56,.39,.18)*sun;
  if(ray.y<-.02) c=mix(c,vec3(.045,.095,.13),smoothstep(.02,.33,-ray.y));
  return c;
}

// Slopes are analytic, so a broad surface still has clean subpixel highlights.
void wave(inout vec2 slope, vec2 p, vec2 d, float frequency, float strength, float phase) {
  slope+=d*strength*cos(dot(p,d)*frequency+phase);
}
float rippleSlope(float r,float t,float velocity,float width,float frequency,float strength) {
  if(t<=0.) return 0.;
  float x=r-velocity*t;
  float a=strength*smoothstep(0.,.12,t)*exp(-.34*t)*inversesqrt(1.+r)*bell(x/width);
  return a*(frequency*cos(frequency*x)-2.*x/sq(width)*sin(frequency*x));
}
vec2 pondSlope(vec2 p,float t,float farFade,out float ring) {
  vec2 s=vec2(0.);
  wave(s,p,vec2(.23,.973),5.4,.044,t*.58+.64*sin(p.x*.9));
  wave(s,p,vec2(-.44,.898),10.3,.027,t*.71-.9);
  wave(s,p,vec2(.7,.714),17.9,.016*farFade,-t*.83+1.2*sin(p.y*.72));
  wave(s,p,vec2(-.11,.994),30.5,.013*farFade,t*1.1+.8*sin(p.x*1.81));
  wave(s,p,vec2(.37,.929),49.,.008*farFade,-t*.98+1.2*sin(p.x*3.1));
  float r=length(p); float dt=t-1.8;
  float slope=rippleSlope(r,dt,1.95,.40+.12*max(dt,0.),13.5,.054);
  slope+=rippleSlope(r,dt-.26,1.52,.37+.08*max(dt,0.),15.1,.043);
  slope+=rippleSlope(r,dt-.91,1.44,.34+.11*max(dt,0.),14.4,.037);
  ring=slope;
  return s+p/max(r,.012)*slope;
}

// The crown and rebound are part of the water surface. The crown lip has ten
// irregular scallops, rather than a rigid, perfectly round wall.
float splashHeight(vec2 p,float dt) {
  float r=length(p); float angle=atan(p.y,p.x);
  float crown=bell((dt-.25)/.205)*smoothstep(0.,.08,dt);
  float rim=.10+.46*clamp(dt,0.,.72);
  rim+=.014*sin(6.*angle+.4)+.009*sin(3.*angle-1.1);
  float points=.68+.32*pow(.5+.5*cos(10.*angle+.65*sin(3.*angle)),1.8);
  float wall=.26*crown*points*bell((r-rim)/(.041+.044*max(0.,dt)));
  float crater=-.135*bell((dt-.19)/.185)*bell(r/.138)*smoothstep(0.,.055,dt);
  float rebound=bell((dt-.94)/.255);
  float jet=.43*rebound*bell(r/(.067+.03*(1.-rebound)));
  return wall+crater+jet+.065*rebound*bell(r/.185);
}

vec2 boxRange(vec3 ro,vec3 rd) {
  vec3 safeRd=vec3(abs(rd.x)<.00001?.00001:rd.x,rd.y,rd.z);
  vec3 a=(vec3(-.63,-.18,-.63)-ro)/safeRd;
  vec3 b=(vec3(.63,.60,.63)-ro)/safeRd;
  vec3 lo=min(a,b), hi=max(a,b);
  return vec2(max(max(lo.x,lo.y),lo.z),min(min(hi.x,hi.y),hi.z));
}

float splashDistance(vec3 ro,vec3 rd,float dt,float baseDistance) {
  if(dt<=0.||dt>1.65) return baseDistance;
  vec2 hit=boxRange(ro,rd);
  if(hit.x>hit.y || hit.y<=0.) return baseDistance;
  vec3 entry=ro+rd*hit.x;
  if(entry.y<=splashHeight(entry.xz,dt)) return baseDistance;
  float stepSize=(hit.y-hit.x)/34.; float prev=hit.x;
  for(int i=1;i<=34;i++) {
    float distance=hit.x+float(i)*stepSize; vec3 p=ro+rd*distance;
    if(p.y<=splashHeight(p.xz,dt)) {
      float high=distance;
      for(int j=0;j<5;j++) {
        float mid=(prev+high)*.5; vec3 q=ro+rd*mid;
        if(q.y>splashHeight(q.xz,dt)) prev=mid; else high=mid;
      }
      return (prev+high)*.5;
    }
    prev=distance;
  }
  return baseDistance;
}

vec3 pool(vec3 rd,vec3 p,vec3 n) {
  float fresnel=pow(1.-max(dot(-rd,n),0.),3.);
  vec3 reflected=sky(reflect(rd,n));
  vec3 depth=mix(vec3(.04,.095,.139),vec3(.088,.17,.18),.5+.5*sin(.7*p.x-.37*p.z));
  return mix(depth,reflected,.70+.23*fresnel);
}

void bead(vec3 ro,vec3 rd,vec3 center,vec3 radii,inout float nearest,inout vec3 color) {
  vec3 o=(ro-center)/radii; vec3 d=rd/radii;
  float a=dot(d,d), b=dot(d,o), c=dot(o,o)-1.; float discriminant=b*b-a*c;
  if(discriminant<=0.) return;
  float distance=(-b-sqrt(discriminant))/a;
  if(distance<=0. || distance>=nearest) return;
  vec3 local=(ro+distance*rd-center)/radii;
  vec3 n=normalize(local/radii);
  float facing=max(dot(-rd,n),0.);
  float f=.02+.98*pow(1.-facing,4.);
  vec3 mirror=sky(reflect(rd,n));
  // A droplet images the horizon upside down. The dark band and compressed
  // golden caustic make the transparent silhouette visible against the pool.
  vec3 internal=normalize(vec3(-local.x*1.3,-local.y*1.55+.26,-1.));
  vec3 lens=sky(internal)*vec3(.88,.96,1.03);
  if(hasPhoto) lens=mix(lens,imageAt(gl_FragCoord.xy/resolution-vec2(local.x*resolution.y/resolution.x,local.y)*.13),.4);
  float rim=pow(1.-facing,2.0);
  lens+=vec3(.80,.58,.28)*bell((local.y+.63+.14*local.x)/.13)*bell((local.x+.19)/.64);
  vec3 glass=mix(lens,mirror,f)+vec3(.22,.29,.29)*rim;
  vec3 halfLight=normalize(normalize(vec3(-.52,.77,.29))-rd);
  glass+=vec3(.92,.83,.64)*pow(max(dot(n,halfLight),0.),100.);
  color=glass; nearest=distance;
}

// A surface of revolution with a rounded base, a full lower belly and a pinched tip.
// Height u runs from the bottom (0) to the tip (1); the widest section is at u=1/4.
float dropSurface(vec3 p,float radius,float height) {
  float u=clamp(p.y/height,0.,1.);
  float taper=1.-u;
  return dot(p.xz,p.xz)/(radius*radius)-(256./27.)*u*taper*taper*taper;
}

void fallingDrop(vec3 ro,vec3 rd,float bottom,float radius,float height,inout float nearest,inout vec3 color) {
  vec3 origin=ro-vec3(0.,bottom,0.);
  // Clip the ray to the narrow cylinder around this drop before sampling the profile.
  float a=dot(rd.xz,rd.xz), b=dot(origin.xz,rd.xz);
  float disc=b*b-a*(dot(origin.xz,origin.xz)-radius*radius);
  if(disc<=0. || abs(rd.y)<.0001) return;
  vec2 cap=(vec2(0.,height)-origin.y)/rd.y;
  float root=sqrt(disc);
  float entry=max(max((-b-root)/a,min(cap.x,cap.y)),0.);
  float exitD=min(min((-b+root)/a,max(cap.x,cap.y)),nearest);
  if(exitD<=entry) return;
  float lo=entry, hi=entry;
  bool hit=false;
  for(int i=1;i<=28;i++) {
    hi=mix(entry,exitD,float(i)/28.);
    if(dropSurface(origin+rd*hi,radius,height)<=0.) { hit=true; break; }
    lo=hi;
  }
  if(!hit) return;
  for(int i=0;i<6;i++) {
    float mid=.5*(lo+hi);
    if(dropSurface(origin+rd*mid,radius,height)>0.) lo=mid; else hi=mid;
  }
  nearest=.5*(lo+hi);
  vec3 p=origin+rd*nearest;
  float u=clamp(p.y/height,0.,1.), taper=1.-u;
  vec3 n=normalize(vec3(2.*p.x/sq(radius),-(256./27.)*sq(taper)*(1.-4.*u)/height,2.*p.z/sq(radius)));
  vec3 rayThrough=refract(rd,n,1./1.333), rayMirror=reflect(rd,n);
  float grazing=1.-max(dot(-rd,n),0.);
  vec3 lens=sky(rayThrough), mirror=sky(rayMirror);
  if(hasPhoto) {
    vec2 uv=gl_FragCoord.xy/resolution;
    lens=imageAt(uv+vec2(rayThrough.x*resolution.y/resolution.x,rayThrough.y)*.33);
    mirror=imageAt(vec2(.5+.47*rayMirror.x,.58+.40*rayMirror.y));
  }
  float rim=pow(grazing,2.2);
  color=mix(lens*vec3(.89,1.01,1.07),mirror,.05+.91*rim);
  vec3 softbox=normalize(vec3(-.56,.68,.46));
  float glint=max(dot(n,normalize(softbox-rd)),0.);
  color+=vec3(.70,.81,.78)*pow(glint,38.)+vec3(.98,.82,.50)*pow(glint,165.);
  color+=vec3(.68,.67,.51)*rim;
  color+=vec3(.57,.39,.19)*bell((u-.09+.065*p.x/radius)/.045)*bell(p.x/(.84*radius));
}

void main() {
  vec2 uv=(gl_FragCoord.xy-.5*resolution)/resolution.y;
  vec3 ro=vec3(0.,1.48,3.35); vec3 f=normalize(vec3(0.,.45,0.)-ro);
  vec3 right=vec3(1.,0.,0.); vec3 up=normalize(cross(right,f));
  vec3 rd=normalize(f*1.18+uv.x*right+uv.y*up);
  float dt=seconds-1.8;
  float nearest=1000.; vec3 color;
  vec2 screen=gl_FragCoord.xy/resolution;
  if(rd.y>=-.008) color=hasPhoto?imageAt(screen):sky(rd);
  else {
    float base=-ro.y/rd.y;
    nearest=splashDistance(ro,rd,dt,base);
    vec3 p=ro+rd*nearest;
    float rings=0.;
    vec2 slope=pondSlope(p.xz,seconds,1.-smoothstep(7.,22.,nearest),rings);
    for(int i=0;i<3;i++) {
      if(i>=tapCount) break;
      vec3 tap=tapEvents[i];
      // Reconstruct the point on the pond under the finger with this camera.
      vec3 tapRay=f*1.18+(tap.x-.5)*resolution.x/resolution.y*right+(.5-tap.y)*up;
      vec2 offset=p.xz-(ro.xz-ro.y*tapRay.xz/tapRay.y);
      float r=length(offset), age=seconds-tap.z;
      float ring=rippleSlope(r,age,1.5,.21+.12*age,17.,.044)*(1.-smoothstep(.72,1.4,age));
      slope+=offset/max(r,.012)*ring;
      rings+=ring;
    }
    if(dt>0.&&dt<1.65&&dot(p.xz,p.xz)<.34) {
      float e=.003;
      slope+=vec2(splashHeight(p.xz+vec2(e,0.),dt)-splashHeight(p.xz-vec2(e,0.),dt),splashHeight(p.xz+vec2(0.,e),dt)-splashHeight(p.xz-vec2(0.,e),dt))/(2.*e);
    }
    vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
    color=pool(rd,p,n);
    if(hasPhoto) {
      float water=1.-smoothstep(.66,.76,screen.y);
      vec2 bend=vec2(n.x*resolution.y/resolution.x,n.z)*vec2(.069,.074);
      vec3 plate=imageAt(screen+bend*water);
      float splash=smoothstep(.006,.09,abs(p.y));
      float edge=min(1.,abs(rings)*2.4);
      color=mix(plate,color,water*(.035+.23*edge+.64*splash));
      color+=vec3(.12,.092,.049)*clamp(-rings,-.55,.60)*water;
      // The steep lip reflects the bright horizon while the flat pond reflects the trees.
      vec3 mirrorDir=reflect(rd,n);
      vec2 horizonUv=vec2(.56+.41*mirrorDir.x,.79+.18*mirrorDir.y);
      vec3 horizonColor=imageAt(horizonUv);
      float grazing=pow(1.-abs(dot(n,-rd)),2.);
      float narrowHorizon=bell((mirrorDir.y-.17)/.14);
      float slant=clamp(length(n.xz)*1.35,0.,1.);
      float reflectionMix=splash*(.24+.40*grazing);
      color=mix(color,horizonColor,reflectionMix);
      color+=splash*slant*(vec3(.68,.46,.20)*narrowHorizon+vec3(.40,.43,.40)*grazing);
    }
    if(dt<.04) color*=1.-.18*bell(length(p.xz)/(.16+.13*max(-dt,0.)))*smoothstep(-.9,-.03,dt);
    if(!hasPhoto) color=mix(color,vec3(.28,.32,.39),smoothstep(20.,120.,nearest)*.7);
  }
  if(dt<.07) {
    float fall=clamp(seconds/1.8,0.,1.);
    float squash=smoothstep(-.065,.07,dt);
    float bottom=.73*(1.-fall*fall)-max(0.,dt)*2.5;
    fallingDrop(ro,rd,bottom,.126+.041*squash,(.466+.030*fall)*(1.-.79*squash),nearest,color);
  }
  if(dt>.07&&dt<.97) {
    for(int i=0;i<9;i++) {
      float k=float(i),a=k*2.39996+.41;
      float age=dt-(.08+.055*fract(k*.482));
      float vr=.32+.45*fract(k*.367+.17);
      float vy=.83+.64*fract(k*.745+.34);
      float y=.10+vy*age-2.75*age*age;
      if(age>0.&&y>.014) {
        float r=.18+vr*age, size=.014+.014*fract(k*.617+.2);
        bead(ro,rd,vec3(cos(a)*r,y,sin(a)*r),vec3(size,size*1.12,size),nearest,color);
      }
    }
  }
  if(dt>.96&&dt<1.58) {
    float age=dt-.96; float y=.429+.47*age-2.64*age*age;
    if(y>.02) bead(ro,rd,vec3(.018*age,y,0.),vec3(.045,.057,.046),nearest,color);
  }
  color*=1.-(hasPhoto?.035:.17)*clamp(dot((screen-.5)*1.4,(screen-.5)*1.4),0.,1.);
  color+=(hash(gl_FragCoord.xy)-.5)*.005;
  gl_FragColor=vec4(clamp(color,0.,1.),1.);
}`;

  function waterShader() {
    const surface = document.createElement('canvas');
    const gl = surface.getContext('webgl', {alpha:false, antialias:false, depth:false, stencil:false, powerPreference:'low-power'});
    if (!gl) return null;
    const program = gl.createProgram();
    const shaders = [];
    try {
      for (const [kind, source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]) {
        const shader = gl.createShader(kind);
        shaders.push(shader);
        gl.shaderSource(shader,source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program,shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    } catch {
      gl.deleteProgram(program);
      return null;
    } finally { shaders.forEach(shader => gl.deleteShader(shader)); }
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program,'aPosition');
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
    const size = gl.getUniformLocation(program,'resolution');
    const clock = gl.getUniformLocation(program,'seconds');
    const tapCount = gl.getUniformLocation(program,'tapCount');
    const tapEvents = gl.getUniformLocation(program,'tapEvents[0]');
    const tapValues = new Float32Array(9);
    const photoFlag = gl.getUniformLocation(program,'hasPhoto');
    const photoCrop = gl.getUniformLocation(program,'photoCrop');
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([0,0,0]));
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
    let previous=null, photoReady=false;
    return {
      render(ctx,w,h,t,image,taps) {
        if (gl.isContextLost()) return false;
        if (image!==previous) {
          previous=image;
          photoReady=false;
          if (image) {
            try {
              gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,image);
              photoReady=gl.getError()===gl.NO_ERROR;
            } catch { /* An unavailable cross-origin photograph leaves the procedural sky visible. */ }
          }
        }
        if (surface.width!==w || surface.height!==h) { surface.width=w; surface.height=h; }
        gl.viewport(0,0,w,h);
        gl.uniform2f(size,w,h);
        gl.uniform1f(clock,t);
        gl.uniform1i(tapCount,taps.length);
        if (taps.length) {
          for (let i=0;i<taps.length;i++) {
            tapValues[3*i]=taps[i].x;
            tapValues[3*i+1]=taps[i].y;
            tapValues[3*i+2]=taps[i].seconds;
          }
          gl.uniform3fv(tapEvents,tapValues);
        }
        gl.uniform1i(photoFlag,photoReady?1:0);
        if (photoReady) {
          const aspect = (image.naturalWidth || image.width) / (image.naturalHeight || image.height);
          gl.uniform2f(photoCrop,Math.min(1,w/h/aspect),Math.min(1,aspect*h/w));
        }
        gl.drawArrays(gl.TRIANGLES,0,3);
        ctx.drawImage(surface,0,0);
        return true;
      },
      destroy() { gl.deleteTexture(tex); gl.deleteBuffer(buffer); gl.deleteProgram(program); surface.width=surface.height=1; }
    };
  }

  const circle = Math.PI*2;
  const clamp01 = x => Math.max(0,Math.min(1,x));
  const random = i => { const x=Math.sin(i*73.83+7.09)*42891.73; return x-Math.floor(x); };

  function makePlate(w,h,image) {
    const plate=document.createElement('canvas');
    plate.width=w; plate.height=h;
    const ctx=plate.getContext('2d',{alpha:false});
    if (image) {
      const iw=image.naturalWidth||image.width, ih=image.naturalHeight||image.height;
      const scale=Math.max(w/iw,h/ih);
      ctx.drawImage(image,(w-iw*scale)/2,(h-ih*scale)/2,iw*scale,ih*scale);
      return plate;
    }
    const dusk=ctx.createLinearGradient(0,0,0,h);
    dusk.addColorStop(0,'#303d56'); dusk.addColorStop(.17,'#7e7380'); dusk.addColorStop(.24,'#495361');
    dusk.addColorStop(.43,'#394a5c'); dusk.addColorStop(.72,'#283f54'); dusk.addColorStop(1,'#122d3f');
    ctx.fillStyle=dusk; ctx.fillRect(0,0,w,h);
    ctx.save(); ctx.translate(w*.39,h*.27); ctx.scale(w*.55,h*.29);
    const glow=ctx.createRadialGradient(0,0,0,0,0,1);
    glow.addColorStop(0,'#edbb83c9'); glow.addColorStop(.24,'#d8a88080'); glow.addColorStop(.67,'#b590801d'); glow.addColorStop(1,'#9d878700');
    ctx.fillStyle=glow; ctx.fillRect(-1,-1,2,2); ctx.restore();
    for(let i=0;i<1900;i++) {
      const x=random(i*7+1)*w, depth=random(i*7+2)**1.4, y=h*(.235+.765*depth);
      const spot=Math.exp(-(((x/w-.39)/(.085+.18*depth))**2)-(((depth-.11)/.42)**2));
      const width=(.002+random(i*7+3)*(.035+.072*depth))*w;
      ctx.strokeStyle=random(i*7+4)>.48?`rgba(237,193,144,${(.025+.30*spot)*random(i*7+5)})`:`rgba(9,28,43,${.06+.12*random(i*7+5)})`;
      ctx.lineWidth=(.4+random(i*7+6)*1.7*depth)*h/620;
      ctx.beginPath(); ctx.moveTo(x-width,y);
      ctx.bezierCurveTo(x-width*.44,y+h*.003*depth,x+width*.32,y-h*.003*depth,x+width,y); ctx.stroke();
    }
    return plate;
  }

  function drop2D(ctx,plate,x,y,rx,ry) {
    if(ry<.5||rx<.5) return;
    ctx.save(); ctx.translate(x,y); ctx.scale(rx,ry);
    ctx.beginPath(); ctx.arc(0,0,1,0,circle); ctx.clip();
    // The minified, inverted environment occupies the interior of the water lens.
    ctx.save(); ctx.rotate(Math.PI); ctx.drawImage(plate,-1.4,-1.12,2.8,2.32); ctx.restore();
    const shade=ctx.createRadialGradient(-.36,-.44,.05,.04,.04,1.09);
    shade.addColorStop(0,'#e9ce9a45'); shade.addColorStop(.35,'#adc5ca10'); shade.addColorStop(.64,'#16293754');
    shade.addColorStop(.82,'#d2b18775'); shade.addColorStop(.92,'#173242c2'); shade.addColorStop(1,'#ebd8ba');
    ctx.fillStyle=shade; ctx.fillRect(-1,-1,2,2);
    ctx.strokeStyle='rgba(246,219,173,.88)'; ctx.lineWidth=.055;
    ctx.beginPath(); ctx.ellipse(-.06,.02,.83,.8,-.19,.35,2.18); ctx.stroke();
    ctx.fillStyle='rgba(255,243,209,.92)'; ctx.beginPath(); ctx.ellipse(-.36,-.51,.18,.075,-.58,0,circle); ctx.fill();
    ctx.restore();
  }

  function fallingDrop2D(ctx,plate,x,bottom,radius,height) {
    ctx.save();
    ctx.translate(x,bottom);
    ctx.scale(radius,height);
    // Both flanks leave the tip vertically and turn out into the lower belly.
    const outline=new Path2D();
    outline.moveTo(0,-1);
    outline.bezierCurveTo(.03,-.79,.39,-.63,.75,-.48);
    outline.bezierCurveTo(1.23,-.28,1.03,-.06,.48,-.016);
    outline.bezierCurveTo(.19,.007,-.19,.007,-.48,-.016);
    outline.bezierCurveTo(-1.03,-.06,-1.23,-.28,-.75,-.48);
    outline.bezierCurveTo(-.39,-.63,-.03,-.79,0,-1);
    outline.closePath();
    ctx.clip(outline);
    ctx.save(); ctx.translate(0,-.45); ctx.rotate(Math.PI);
    ctx.drawImage(plate,-1.7,-.76,3.4,1.75); ctx.restore();
    const tint=ctx.createLinearGradient(-1,-.6,.9,-.35);
    tint.addColorStop(0,'#eaf5efa6'); tint.addColorStop(.2,'#28434d80');
    tint.addColorStop(.40,'#bad2ce33'); tint.addColorStop(.68,'#e9dfbf36');
    tint.addColorStop(.89,'#1735408f'); tint.addColorStop(1,'#f5deabe0');
    ctx.fillStyle=tint; ctx.fillRect(-1.2,-1.01,2.4,1.03);
    ctx.strokeStyle='#deede9bd'; ctx.lineWidth=.045; ctx.stroke(outline);
    ctx.lineCap='round'; ctx.strokeStyle='#faf3dcdf'; ctx.lineWidth=.057;
    ctx.beginPath(); ctx.moveTo(-.31,-.65); ctx.bezierCurveTo(-.40,-.60,-.69,-.48,-.73,-.41); ctx.stroke();
    ctx.strokeStyle='#ffddb0cb'; ctx.lineWidth=.047;
    ctx.beginPath(); ctx.moveTo(-.64,-.10); ctx.bezierCurveTo(-.33,-.05,.15,-.047,.38,-.076); ctx.stroke();
    ctx.restore();
  }

  function drawRing(ctx,plate,x,y,rx,ry,alpha,width) {
    if(rx<=1||ry<=.5||alpha<.001) return;
    ctx.save(); ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,circle);
    ctx.ellipse(x,y,Math.max(.15,rx-width),Math.max(.15,ry-width*.47),0,0,circle); ctx.clip('evenodd');
    ctx.globalAlpha=alpha*.75; ctx.drawImage(plate,0,-width*1.35); ctx.restore();
    ctx.save(); ctx.lineWidth=Math.max(.45,width*.39);
    ctx.strokeStyle=`rgba(19,37,56,${alpha*.55})`; ctx.beginPath(); ctx.ellipse(x,y+width*.42,rx,ry,0,0,circle); ctx.stroke();
    const light=ctx.createLinearGradient(x-rx,y,x+rx,y);
    light.addColorStop(0,`rgba(188,200,207,${alpha*.28})`); light.addColorStop(.29,`rgba(248,211,161,${alpha*.87})`);
    light.addColorStop(.65,`rgba(181,192,200,${alpha*.45})`); light.addColorStop(1,`rgba(217,202,177,${alpha*.21})`);
    ctx.strokeStyle=light; ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,circle); ctx.stroke(); ctx.restore();
  }

  function drawCrown(ctx,plate,x,y,unit,age) {
    const strength=Math.exp(-(((age-.25)/.20)**2))*clamp01(age/.07);
    if(strength<.012) return;
    const r=unit*(.036+Math.min(age,.8)*.14), ry=r*.36;
    const lift=unit*.088*strength;
    for(const front of [false,true]) {
      const start=front?0:Math.PI;
      ctx.beginPath();
      for(let j=0;j<=60;j++) {
        const a=start+j*Math.PI/60, peaks=.35+.65*(.5+.5*Math.cos(10*a+.6*Math.sin(3*a)))**1.5;
        const px=x+Math.cos(a)*r*(1+.05*Math.sin(3*a)), py=y+Math.sin(a)*ry-lift*peaks;
        if(j===0) ctx.moveTo(px,py); else ctx.lineTo(px,py);
      }
      ctx.ellipse(x,y,r*.75,ry*.75,0,start+Math.PI,start,true); ctx.closePath();
      const film=ctx.createLinearGradient(x,y-lift,x,y+ry);
      film.addColorStop(0,front?'#d1bd9cd9':'#d4c3a6a6'); film.addColorStop(.3,'#647d8cb3'); film.addColorStop(.7,'#263f54cf'); film.addColorStop(1,'#b69d7978');
      ctx.fillStyle=film; ctx.fill(); ctx.strokeStyle='rgba(231,211,178,.68)'; ctx.lineWidth=Math.max(.48,unit*.0017); ctx.stroke();
    }
    for(let i=0;i<9;i++) {
      const a=i*2.39996+.41, life=age-.07-.06*random(i+1);
      const height=(.3+.21*random(i+7))*life-.87*life*life;
      if(life<=0||height<=0) continue;
      const radius=unit*(.048+(.12+.15*random(i+3))*life), s=unit*(.004+.004*random(i+11));
      drop2D(ctx,plate,x+radius*Math.cos(a),y+radius*.36*Math.sin(a)-height*unit,s,s*1.17);
    }
  }

  function drawPool2D(ctx,plate,w,h,t) {
    ctx.drawImage(plate,0,0);
    const x=w*.5, y=h*.645, unit=h, dt=t-1.8;
    for(const lag of [0,.30,.91]) {
      const age=dt-lag;
      if(age<0) continue;
      for(let i=0;i<3;i++) {
        const travel=age-i*.098;
        const rx=unit*.49*travel;
        const alpha=clamp01(travel/.11)*Math.exp(-age*.71-i*.39)*(lag===0?1:.65);
        if(travel>0) drawRing(ctx,plate,x,y,rx,rx*(.35+.026*travel),alpha,unit*(.003+.003*age));
      }
    }
    if(dt>0&&dt<.94) drawCrown(ctx,plate,x,y,unit,dt);
    if(dt>.3&&dt<1.65) {
      const jet=Math.exp(-(((dt-.94)/.255)**2));
      const high=unit*.149*jet, base=unit*.036, tip=unit*.008*jet;
      if(high>.7) {
        ctx.save(); ctx.translate(x,y); ctx.beginPath(); ctx.moveTo(-base,0);
        ctx.bezierCurveTo(-base*.23,-high*.09,-tip,-high*.83,-tip,-high*.95);
        ctx.bezierCurveTo(-tip,-high*1.03,tip,-high*1.03,tip,-high*.95);
        ctx.bezierCurveTo(tip,-high*.75,base*.25,-high*.07,base,0);
        const lip=ctx.createLinearGradient(-base,0,base,0);
        lip.addColorStop(0,'#43536744'); lip.addColorStop(.38,'#adab9d'); lip.addColorStop(.48,'#dec29a'); lip.addColorStop(.55,'#6c7b86'); lip.addColorStop(.67,'#33485b'); lip.addColorStop(1,'#6c7c8755');
        ctx.fillStyle=lip; ctx.fill(); ctx.restore();
      }
      if(dt>.96) {
        const age=dt-.96, rise=.139+.16*age-.82*age*age;
        if(rise>0) drop2D(ctx,plate,x+unit*.005*age,y-rise*unit,unit*.013,unit*.017);
      }
    }
    if(dt<.07) {
      const fall=clamp01(t/1.8), fraction=clamp01((dt+.065)/.135);
      const squash=fraction*fraction*(3-2*fraction);
      const bottom=y-unit*.25*(1-fall*fall)+unit*Math.max(0,dt)*.8;
      const height=unit*(.157+.01*fall)*(1-.79*squash);
      fallingDrop2D(ctx,plate,x,Math.min(bottom,y),unit*(.043+.014*squash),Math.min(height,Math.max(0,height+y-bottom)));
    }
  }

  window.createPondRenderer = function createPondRenderer(canvas,backgroundImage=null) {
    const ctx=canvas.getContext('2d',{alpha:false});
    if (!ctx) throw new Error('Canvas rendering unavailable');
    let gpu=null;
    try { gpu=waterShader(); } catch { /* Canvas water is also available without WebGL. */ }
    let image=backgroundImage, backing=null, backingImage=null, destroyed=false;
    let w=1,h=1;
    function resize(width,height) {
      if(destroyed) return;
      width=Math.max(1,Number(width)||1); height=Math.max(1,Number(height)||1);
      const scale=Math.min(window.devicePixelRatio||1,1.4,Math.sqrt(720000/(width*height)));
      const nextW=Math.max(1,Math.round(width*scale)), nextH=Math.max(1,Math.round(height*scale));
      if(nextW!==canvas.width||nextH!==canvas.height) { canvas.width=nextW; canvas.height=nextH; backing=null; }
      w=nextW; h=nextH;
    }
    resize(canvas.clientWidth||canvas.width,canvas.clientHeight||canvas.height);
    return {
      resize,
      setBackground(nextImage) { image=nextImage; },
      render(seconds,taps=[]) {
        if(destroyed) return;
        const t=Math.max(0,Number(seconds)||0);
        const ready=image&&('naturalWidth' in image?image.complete&&image.naturalWidth>0:image.width>0)?image:null;
        if(gpu&&gpu.render(ctx,w,h,t,ready,taps)) return;
        if(!backing||backingImage!==ready) { backing=makePlate(w,h,ready); backingImage=ready; }
        drawPool2D(ctx,backing,w,h,t);
        for (const tap of taps) {
          const age=t-tap.seconds;
          const radius=h*(.16+.16*tap.y)*age;
          const alpha=clamp01(age/.07)*clamp01(1-age/1.4);
          drawRing(ctx,backing,w*tap.x,h*tap.y,radius,radius*(.16+.24*tap.y),alpha,h*.006);
        }
      },
      destroy() { destroyed=true; if(gpu) gpu.destroy(); gpu=null; backing=null; image=null; }
    };
  };
})();
