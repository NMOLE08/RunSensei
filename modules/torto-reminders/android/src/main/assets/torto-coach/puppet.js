// The original images supply color and, when present, silhouette alpha.
const poses = {
  moss: {
    art:'moss.jpg', matte:'moss-matte.png', size:[1536,1024], bounds:[56, 10, 675, 1001], units:1,
    mouth:[521, 138, 76, .245], jaw:[15, 22, 0],
    head:[494, 203, 270, 303], arm:[342, 457, 163, 128],
    eyeLeft:[468, 85, 34, 18], eyeRight:[590, 113, 18, 16],
  },
  jett: {
    art:'jett-portrait.png', size:[1024,1536], bounds:[256, 18, 480, 1495],
    focusX:489, units:1.5,
    mouth:[484, 408, 49, .37], jaw:[15, 22, 1],
    head:[478, 453, 267, 285], arm:[634, 761, 100, 180],
    earTip:[690, 285, 120, 91],
    eyeLeft:[443, 341, 35, 17], eyeRight:[551, 362, 25, 15],
  },
};

const vertex = `
attribute vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }
`;

const fragment = `
precision highp float;
uniform sampler2D art, matte;
uniform vec2 viewport, origin, imageSize;
uniform float zoom, breath, lean, gesture, nod, ears, opening, roundness, blink, units;
uniform vec4 mouth, head, arm, eyeLeft, eyeRight, earTip;
uniform vec3 jaw;
uniform bool hasMatte;

vec2 rotate(vec2 p, float a) {
  float c = cos(a), s = sin(a);
  return vec2(c*p.x - s*p.y, s*p.x + c*p.y);
}
float falloff(vec2 p, vec2 center, vec2 radii) {
  vec2 d = (p-center)/radii;
  return exp(-dot(d,d)*2.1);
}
vec2 eyelid(vec2 p, vec4 eye, float tilt) {
  vec2 q = rotate(p-eye.xy,-tilt);
  float across = 1.0-smoothstep(eye.z*.6,eye.z*1.18,abs(q.x));
  float closed = blink*across;
  float slit = eye.w*(1.0-.90*closed);
  float y = abs(q.y);
  float extent = eye.w*1.75;
  if (y < extent) {
    float mapped = y < slit ? y*eye.w/max(1.0,slit) :
                   mix(eye.w,extent,(y-slit)/max(1.0,extent-slit));
    q.y = sign(q.y)*mapped;
  }
  return eye.xy+rotate(q,tilt);
}
void main() {
  vec2 p = (vec2(gl_FragCoord.x, viewport.y-gl_FragCoord.y)-origin)/zoom;

  // Keep shoes planted. The torso carries the motion and the limbs follow with smaller offsets.
  float pelvis = 1.0 - smoothstep(505.0*units, 940.0*units, p.y);
  float chest = falloff(p, head.xy+units*vec2(-24.0,179.0), units*vec2(292.0,270.0));
  p.x -= lean*pelvis;
  p.y -= breath*pelvis - abs(lean)*chest*.24;
  p -= vec2(gesture*.52, -gesture)*falloff(p, arm.xy, arm.zw);

  float headWeight = (1.0 - smoothstep(head.y-45.0*units,head.y+116.0*units,p.y));
  headWeight *= 1.0-smoothstep(head.z*.51,head.z,abs(p.x-head.x));
  if (jaw.z > .5) {
    // Jett's tipped ear follows her head with a small delay.
    float tip = falloff(p,earTip.xy,earTip.zw);
    p += vec2(ears*.47,-ears)*tip;
  }
  p = head.xy + rotate(p-head.xy,-nod*headWeight);

  vec2 lip = rotate(p-mouth.xy, -mouth.w);
  float width = mouth.z*(1.0-.28*roundness*opening);
  float u = lip.x/width;
  float baseU = clamp(lip.x/mouth.z, -1.0, 1.0);
  float bow = max(0.0,1.0-baseU*baseU)*jaw.x;
  float edge = sqrt(max(0.0,1.0-u*u));
  float gap = jaw.y * opening * edge;
  float center = lip.y - bow;
  float upper = -gap*.13;
  float lower = gap*.87;
  float aperture = smoothstep(.8,2.0,gap) * smoothstep(upper-.65,upper+.7,center)
                    * (1.0-smoothstep(lower-.55,lower+.55,center));
  // Pull the actual lower jaw and lips down around the aperture. Taper into the cheek.
  if (center > 0.0) {
    lip.y -= lower*(1.0-smoothstep(lower,lower+max(19.0*units,jaw.y*1.5),center));
  } else {
    lip.y -= upper*(1.0-smoothstep(-upper, -upper+14.0*units, -center));
  }
  vec2 samplePoint = mouth.xy + rotate(lip,mouth.w);
  if (blink > .001) {
    samplePoint = eyelid(samplePoint,eyeLeft,jaw.z > .5 ? .52 : .18);
    samplePoint = eyelid(samplePoint,eyeRight,jaw.z > .5 ? -.52 : .56);
  }
  if (samplePoint.x < 0.0 || samplePoint.y < 0.0 ||
      samplePoint.x > imageSize.x || samplePoint.y > imageSize.y) discard;
  vec2 uv = samplePoint / imageSize;
  vec4 color = texture2D(art, uv);
  float alpha = hasMatte ? texture2D(matte, uv).r : color.a;
  float vertical = clamp((center-upper)/max(1.0,gap),0.0,1.0);
  vec3 inside = mix(vec3(.095,.047,.032),vec3(.29,.113,.087),vertical);
  float tongue = (1.0-smoothstep(.55,.96,abs(u))) * smoothstep(.66,.96,vertical);
  inside = mix(inside,vec3(.48,.24,.18),tongue*.58);
  if (jaw.z > .5) {
    float incisors = (1.0-smoothstep(.08,.30,abs(u-.19))) *
                     (1.0-smoothstep(.13,.33,vertical)) * smoothstep(4.0,8.0,gap);
    inside = mix(inside,vec3(.88,.77,.63),incisors*.82);
  }
  gl_FragColor = vec4(mix(color.rgb,inside,aperture),alpha);
}
`;

function shader(gl, type, source) {
  const object = gl.createShader(type);
  gl.shaderSource(object, source);
  gl.compileShader(object);
  if (!gl.getShaderParameter(object, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(object));
  return object;
}

function image(url) {
  return new Promise((resolve, reject) => {
    const texture = new Image();
    texture.onload = () => resolve(texture);
    texture.onerror = () => reject(new Error('Could not load ' + url));
    texture.src = url;
  });
}

function fit(pose, width, height, inset) {
  const [left, top, bodyWidth, bodyHeight] = pose.bounds;
  const zoom = Math.min(width / (bodyWidth + 85 * pose.units), height / (bodyHeight + 55 * pose.units));
  return {
    zoom,
    x:width / 2 - (pose.focusX ?? left + bodyWidth / 2) * zoom,
    y:Math.min(height - inset, (height + bodyHeight * zoom) / 2) - (top + bodyHeight) * zoom,
  };
}

export function fitCoachFallback(element, id) {
  const pose = poses[id];
  const box = element.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const {zoom,x,y} = fit(pose,box.width,box.height,9);
  const size = pose.size.map(dimension => dimension * zoom + 'px').join(' ');
  const position = x + 'px ' + y + 'px';
  element.style.backgroundSize = size;
  element.style.backgroundPosition = position;
  element.style.maskSize = size;
  element.style.maskPosition = position;
}

export function createPuppet(canvas, fallback) {
  const gl = canvas.getContext('webgl', {alpha:true, premultipliedAlpha:false, antialias:false});
  if (!gl) return null;
  const program = gl.createProgram();
  gl.attachShader(program,shader(gl,gl.VERTEX_SHADER,vertex));
  gl.attachShader(program,shader(gl,gl.FRAGMENT_SHADER,fragment));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program,'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner,2,gl.FLOAT,false,0,0);
  const handles = {};
  for (const name of ['art','matte','viewport','origin','zoom','breath','lean','gesture','nod','ears','opening','roundness','mouth','head','arm','jaw','eyeLeft','eyeRight','blink','units','imageSize','hasMatte','earTip']) {
    handles[name] = gl.getUniformLocation(program,name);
  }
  gl.uniform1i(handles.art,0);
  gl.uniform1i(handles.matte,1);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const assets = new Map();
  let actor;
  let selected;
  let open = 0, energy = 0, rounded = 0, engagement = 0;
  let lastTime = 0;

  function textureFrom(bitmap, unit) {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return texture;
  }

  async function setCoach(id) {
    selected = id;
    const pose = poses[id];
    if (!assets.has(id)) {
      const files = pose.matte ? [pose.art, pose.matte] : [pose.art];
      assets.set(id, Promise.all(files.map(file => image('/art/'+file))).then(images => ({
        textures:images.map(textureFrom),
        width:images[0].naturalWidth,
        height:images[0].naturalHeight,
      })));
    }
    try {
      const asset = await assets.get(id);
      if (selected !== id) return;
      actor = {...pose, ...asset, id};
      fallback.hidden = true;
    } catch (error) {
      assets.delete(id);
      if (selected !== id) return;
      actor = null;
      gl.clear(gl.COLOR_BUFFER_BIT);
      fallback.hidden = false;
      fitCoachFallback(fallback,id);
      console.warn(error.message);
    }
  }

  function draw(now, {level, roundness, speaking, listening}) {
    if (!actor || gl.isContextLost()) return;
    const dpr = Math.min(2,devicePixelRatio || 1);
    const width = Math.round(canvas.clientWidth*dpr);
    const height = Math.round(canvas.clientHeight*dpr);
    if (!width || !height) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width; canvas.height = height;
      gl.viewport(0,0,width,height);
    }
    const delta = Math.min(60,now-lastTime || 16);
    lastTime = now;
    const t = now/1000;
    const smooth = (value,target,ms) => value+(target-value)*(1-Math.exp(-delta/ms));
    open = smooth(open,speaking ? level : 0,level > open ? 32 : 68);
    energy = smooth(energy,speaking ? level : 0,240);
    rounded = smooth(rounded,roundness,105);
    engagement = smooth(engagement,listening ? .53 : speaking ? 1 : 0,340);
    const jett = actor.id === 'jett';
    const motion = reducedMotion.matches ? .22 : 1;
    const rhythm = jett ? 2.4 : 1.75;
    const pulse = Math.pow(Math.max(0,Math.sin(t*(jett ? 2.9 : 1.7)+.7)),3);
    const breath = (2.4+energy*4.2)*Math.sin(t*rhythm)*motion;
    const lean = (Math.sin(t*rhythm*.63)*5.0+engagement*(jett ? 4.2 : -3.7))*motion;
    const gesture = (jett ? 14.0 : 12.0)*pulse*energy*motion;
    const nod = (Math.sin(t*rhythm*.94)*.027+energy*pulse*(jett ? .065 : .045))*motion;
    const {zoom,x,y} = fit(actor,width,height,9*dpr);
    gl.useProgram(program);
    for (let unit=0;unit<2;unit++) {
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(gl.TEXTURE_2D,actor.textures[unit] ?? actor.textures[0]);
    }
    gl.uniform2f(handles.viewport,width,height);
    gl.uniform2f(handles.imageSize,actor.width,actor.height);
    gl.uniform1i(handles.hasMatte,Boolean(actor.matte));
    gl.uniform2f(handles.origin,x,y);
    gl.uniform1f(handles.zoom,zoom);
    gl.uniform1f(handles.units,actor.units);
    gl.uniform1f(handles.breath,breath*actor.units);
    gl.uniform1f(handles.lean,lean*actor.units);
    gl.uniform1f(handles.gesture,gesture*actor.units);
    gl.uniform1f(handles.nod,nod);
    gl.uniform1f(handles.ears,Math.sin(t*4.1)*3.6*engagement*motion*actor.units);
    gl.uniform1f(handles.opening,open);
    gl.uniform1f(handles.roundness,rounded);
    gl.uniform4fv(handles.mouth,actor.mouth);
    gl.uniform4fv(handles.head,actor.head);
    gl.uniform4fv(handles.arm,actor.arm);
    if (actor.earTip) gl.uniform4fv(handles.earTip,actor.earTip);
    gl.uniform4fv(handles.eyeLeft,actor.eyeLeft);
    gl.uniform4fv(handles.eyeRight,actor.eyeRight);
    const blinkPhase = (t + (jett ? .21 : .77)) % (jett ? 3.9 : 5.3);
    const blink = blinkPhase < .17 ? Math.sin(Math.PI*blinkPhase/.17)**2 : 0;
    gl.uniform1f(handles.blink,blink*(reducedMotion.matches ? .4 : 1));
    gl.uniform3fv(handles.jaw,actor.jaw);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }

  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    fallback.hidden = false;
    if (selected) fitCoachFallback(fallback,selected);
  }, {once:true});
  return {setCoach, draw};
}
