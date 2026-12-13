import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  Points,
  type Scene,
  ShaderMaterial,
} from "three";
import type { Atmosphere } from "./atmosphere";
import type { Channel } from "./channels";

export function surface(rows: Channel) {
  const xyz: number[] = [],
    coords: number[] = [],
    faces: number[] = [];
  let length = 0;
  rows.forEach(([x, y, z, w, d], i) => {
    if (i > 0) {
      const [a, b, c] = rows[i - 1];
      length += Math.hypot(x - a, y - b, z - c);
      const k = i * 2;
      faces.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
    for (const side of [-1, 1]) {
      xyz.push(x + side * w, y, z + side * d);
      coords.push(side, length);
    }
  });
  const geo = new BufferGeometry();
  geo.setAttribute("position", new Float32BufferAttribute(xyz, 3));
  geo.setAttribute("uv", new Float32BufferAttribute(coords, 2));
  geo.setIndex(faces);

  return geo;
}
export function paintWater(
  scene: Scene,
  air: Atmosphere,
  channels: { mill: Channel; crossing: Channel; bridgeX: number },
  high: boolean,
) {
  const material = new ShaderMaterial({
    uniforms: { ...air, bridgeX: { value: channels.bridgeX } },
    side: DoubleSide,
    defines: high ? { RIPPLES: 1 } : {},
    vertexShader: `
 varying vec2 current;
 varying vec3 world;
 void main(){
 current=uv;world=position;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
    fragmentShader: `
 varying vec2 current;
 varying vec3 world;
 uniform float seconds,bridgeX;
 uniform vec3 sunlight;
 uniform vec2 breeze;
 void main(){
 float drop=abs(normalize(cross(dFdx(world),dFdy(world))).y);
 float x=current.x;
 float t=current.y-seconds*1.65;
 float ripple=sin(t*6.+x*16.+sin(x*35.))+sin(t*8.-x*13.);
 float froth=smoothstep(.84,1.,abs(x)+ripple*.032);
 float curtain=sin(x*16.+sin(x*39.)+.54*sin(t*2.+x*7.));
 float silk=.48+.27*curtain+.25*sin(92.*x+curtain+.7*sin(t*4.+x*18.));
 float bubbles=smoothstep(.66,.96,sin(x*34.+sin(t*3.))*sin(t*1.7+x*7.));
 silk+=.24*bubbles;
 vec3 flow=mix(vec3(.038,.32,.40),vec3(.095,.66,.66),.55+.13*ripple);
 vec3 fall=mix(vec3(.12,.58,.79),vec3(.67,1.,1.),silk*silk);
 float shade=1.-smoothstep(0.,1.4,abs(world.x-bridgeX));
 flow*=1.-.26*shade;
 vec3 color=mix(fall,flow,drop);
 #ifdef RIPPLES
 vec3 eye=normalize(cameraPosition-world);
 float glint=sin(t*15.+x*38.+ripple)*.12;
 vec3 n=normalize(vec3(glint+breeze.x*.08,1.,ripple*.12));
 float spec=pow(max(0.,dot(reflect(-sunlight,n),eye)),27.);
 color+=vec3(1.,.91,.67)*spec*drop;
 froth+=.56*smoothstep(1.78,2.,ripple)*silk;
 #endif
 gl_FragColor=vec4(mix(color,vec3(.83,1.,1.),min(1.,froth)),1.);
 #include <colorspace_fragment>
 }`,
  });
  const bodies = [channels.mill, channels.crossing].map(
    (rows) => new Mesh(surface(rows), material),
  );
  scene.add(...bodies);
  const drops: number[] = [];
  for (const [x, y, z] of [
    channels.mill[5],
    channels.mill[8],
    channels.mill.at(-1) ?? channels.mill[0],
  ]) {
    for (let i = 0; i < (high ? 160 : 38); i++) drops.push(x, y, z);
  }
  const points = new BufferGeometry();
  points.setAttribute("position", new Float32BufferAttribute(drops, 3));
  const spray = new ShaderMaterial({
    uniforms: air,
    transparent: true,
    depthWrite: false,
    vertexShader: `
 uniform float seconds;
 uniform vec2 breeze;
 varying float opacity;
 void main(){
 float id=float(gl_VertexID);
 float life=fract(id*.618+seconds*(.68+.27*fract(id*.495)));
 vec3 p=position;
 p.xz+=vec2(sin(id*73.),cos(id*37.))*(.15+.7*life)+breeze*life*.37;
 p.y+=life*(1.-life)*(1.+3.*fract(id*.42));
 vec4 eye=modelViewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*eye;
 gl_PointSize=clamp((id-6.*floor(id/6.)<1.?590.:24.)/max(.1,-eye.z),1.,175.);
 opacity=sin(life*3.14159)*(id-6.*floor(id/6.)<1.?.16:.88);
 }`,
    fragmentShader: `
 varying float opacity;
 void main(){
 float r=length(gl_PointCoord-.5);
 gl_FragColor=vec4(.87,.99,1.,opacity*(1.-smoothstep(.04,.5,r)));
 }`,
  });
  const mist = new Points(points, spray);
  mist.frustumCulled = false;
  scene.add(mist);
  return () => {
    for (const mesh of bodies) mesh.geometry.dispose();
    points.dispose();
    spray.dispose();
    material.dispose();
  };
}
