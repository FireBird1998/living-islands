import {
  BackSide,
  InstancedMesh,
  Mesh,
  Object3D,
  type Scene,
  ShaderMaterial,
  SphereGeometry,
} from "three";
import type { Atmosphere } from "./atmosphere";

// Intersect the view ray with two cloud strata. World-space noise and a
// horizon fade avoid a wrap seam when turning or crossing a cell boundary.
export function paintVeil(scene: Scene, air: Atmosphere, high: boolean) {
  const geometry = new SphereGeometry(1, 32, 16);
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    uniforms: air,
    defines: high ? { VEIL_DETAIL: 1 } : {},
    vertexShader: `
 varying vec3 sight;
 void main(){
   sight=position;
   vec4 p = projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
   gl_Position=p.xyww;
 }
 `,
    fragmentShader: `
 uniform vec3 sunlight;
 uniform vec2 breeze;
 uniform float seconds;
 varying vec3 sight;
 float hash(vec2 p){
  vec3 q = fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
 }
 float field(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
 }
 float clouds(vec2 p){
  float v=field(p)*.58+field(p*2.3+15.)*.27;
  #ifdef VEIL_DETAIL
   v+=field(p*5.1)*.11+field(p*11.6)*.04;
  #else
   v+=.075;
  #endif
  return v;
 }
 void main(){
  vec3 d=normalize(sight);
  float y=d.y;
  float glow=pow(max(0.,dot(d,normalize(vec3(sunlight.x,.19,sunlight.z)))),6.);
  vec3 dawn=vec3(1.,.765,.58);
  vec3 sky=mix(dawn,vec3(.17,.54,.93),smoothstep(-.04,.24,y));
  sky+=glow*vec3(.68,.32,.09);
  vec2 drift=breeze*seconds;
  if(y>0.){
   vec2 p=(d.xz*14./max(y,.05)+cameraPosition.xz-drift*.5)*vec2(.016,.044);
   sky=mix(sky,vec3(1.,.9,.8),.48*smoothstep(.52,.76,clouds(p))*smoothstep(0.,.07,y));
  } else {
   vec2 p=(d.xz*(cameraPosition.y+9.)/max(.025,-y)+cameraPosition.xz-drift)*.06;
   vec2 q=(d.xz*(cameraPosition.y+17.)/max(.025,-y)+cameraPosition.xz-drift*.4)*.041;
   float rear=clouds(q);
   float nearBank=clouds(p);
   float rim=nearBank-clouds(p+sunlight.xz*.16);
   vec3 distant=mix(vec3(.22,.31,.62),vec3(1.,.86,.84),smoothstep(.27,.72,rear));
   vec3 bank=mix(vec3(.46,.51,.84),vec3(1.,.97,.91),smoothstep(.31,.66,nearBank-rim*.9));
   vec3 veil=mix(distant,bank,smoothstep(.35,.53,nearBank));
   sky=mix(sky,veil,smoothstep(.018,.21,-y));
  }
  gl_FragColor=vec4(sky,1.);
  #include <colorspace_fragment>
 }
 `,
  });
  const dome = new Mesh(geometry, material);
  dome.name = "Veil";
  dome.frustumCulled = false;
  dome.renderOrder = 100;
  scene.add(dome);
  const puff = new SphereGeometry(1, high ? 14 : 8, high ? 9 : 5);
  const haze = new ShaderMaterial({
    uniforms: air,
    vertexShader: `
      uniform float seconds;
      uniform vec3 wake;
      varying float shade;
      uniform vec2 breeze;
      varying float distanceToEye;
      varying vec3 n;
      void main(){
        vec4 p=instanceMatrix*vec4(position,1.);
        p.xz+=breeze*1.8*sin(.14*seconds+.015*p.z);
        vec2 delta=p.xz-wake.xy;
        shade=wake.z*(1.-smoothstep(0.,21.,length(delta)));
        p.y-=shade*4.;
        vec4 eye=viewMatrix*p;
        distanceToEye=length(eye.xyz);
        n=normal;
        gl_Position=projectionMatrix*eye;
      }
    `,
    fragmentShader: `
      uniform vec3 sunlight;
      varying float shade;
      varying float distanceToEye;
      varying vec3 n;
      void main(){
        float light=dot(normalize(n),sunlight)*.23+n.y*.56;
        vec3 cloud=mix(vec3(.36,.47,.8),vec3(1.,.91,.83),smoothstep(-.21,.45,light));
        gl_FragColor=vec4(mix(cloud*(1.-.52*shade),vec3(1.,.8,.72),smoothstep(51.,123.,distanceToEye)),1.);
        #include <colorspace_fragment>
      }
    `,
  });
  const wisps = new InstancedMesh(puff, haze, high ? 290 : 145);
  const pose = new Object3D();
  for (let i = 0; i < wisps.count; i++) {
    const angle = i * 2.4,
      radius = 34 + ((i * 37) % 67);
    pose.position.set(
      Math.sin(angle) * radius,
      -10 + Math.sin(i * 7.6) * 3,
      -19 + Math.cos(angle) * radius,
    );
    pose.scale.set(8 + 4 * Math.cos(i * 1.7), 4 + Math.cos(i), 7);
    pose.updateMatrix();
    wisps.setMatrixAt(i, pose.matrix);
  }
  wisps.name = "CloudBanks";
  scene.add(wisps);
  return () => {
    puff.dispose();
    haze.dispose();
    wisps.dispose();
    geometry.dispose();
    material.dispose();
  };
}
