/** Atelier director bundle loader. WebGL only; physically split diffuse transfer pinned to Three r187. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

export const DIRECTOR_THREE_REVISION = '187';
export const LIGHTMAP_INTENSITY = Math.PI;
const profile = 'atelier-r187-physical-lightmap';
const finite = n => typeof n === 'number' && Number.isFinite(n);
const fail = msg => { throw new Error('Director bundle: ' + msg); };
const positive = (n, label) => finite(n) && n > 0 ? n : fail(label + ' must be positive');
const checked = (v, label) => Array.isArray(v) && v.length === 3 && v.every(finite) ? v : fail('invalid ' + label);
function localURL(rel, base) {
  if (typeof rel !== 'string' || !rel.trim()) fail('missing asset URL');
  const url = new URL(rel, base);
  if (!['http:', 'https:'].includes(url.protocol) || url.origin !== window.location.origin) fail('asset must be same-origin: ' + url.href);
  return url.href;
}
async function json(url) {
  const r = await fetch(url);
  if (!r.ok) fail('HTTP ' + r.status + ': ' + url);
  try { return await r.json(); } catch { return fail('invalid JSON: ' + url); }
}

export function blenderPoint(v) {
  const [x,y,z] = checked(v, 'Blender XYZ vector');
  return new THREE.Vector3(x,z,-y);
}
export function verticalFov(hfov, aspect) {
  positive(aspect,'aspect');
  if (!finite(hfov) || hfov <= 0 || hfov >= 180) fail('invalid horizontal FOV');
  return THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(hfov) / 2) / aspect));
}
export function createDirectorCamera(def, aspect = def.aspect) {
  const near = def.near ?? 0.025;
  const far = def.far ?? 160;
  const eye = blenderPoint(def.position), aim = blenderPoint(def.target);
  const up = blenderPoint(def.up ?? [0,0,1]).normalize();
  if (eye.distanceToSquared(aim) < 1e-12 || up.lengthSq() < 1e-12 || new THREE.Vector3().subVectors(aim, eye).cross(up).lengthSq() < 1e-12)
    fail('camera target and up must define an orientation');
  positive(near, 'near'); positive(far - near, 'far minus near');
  const cam = new THREE.PerspectiveCamera(verticalFov(def.hfov, aspect), aspect, near, far);
  cam.name = def.id;
  cam.position.copy(eye);
  cam.up.copy(up);
  cam.lookAt(aim);
  cam.userData.horizontalFov = def.hfov;
  return cam;
}

function patchMaterial(material, atlas) {
  if (!material?.isMeshStandardMaterial) fail('EXR bake assigned to non-PBR material: ' + material?.name);
  if (material.lightMap) fail('conflicting authored lightMap: ' + material.name);
  const m = material.clone();
  m.lightMap = atlas;
  m.lightMapIntensity = LIGHTMAP_INTENSITY;

  // Separate baked diffuse from dynamic reflection. Leave IBL irradiance present for
  // specular multiple scattering, while removing the *diffuse* addition it also makes.
  // Do not attenuate baked diffuse with cavity AO a second time; leave specular AO intact.
  m.onBeforeCompile = shader => {
    const patch = (enclosing, token, replacement) => {
      if (!shader.fragmentShader.includes(enclosing)) fail('r187 shader splice missing ' + enclosing);
      const key = enclosing.slice(10,-1);
      const chunk = THREE.ShaderChunk[key];
      if (token && !chunk.includes(token)) fail('r187 shader expression changed: ' + token);
      shader.fragmentShader = shader.fragmentShader.replace(enclosing, token ? chunk.replace(token,replacement) : replacement);
    };
    patch('#include <lights_physical_pars_fragment>',
      'reflectedLight.indirectDiffuse += indirectDiffuse;',
      '/* scene-linear EXR owns opaque diffuse, including indirect */');
    patch('#include <lights_fragment_maps>', null,
      'reflectedLight.directDiffuse = vec3(0.0);\nirradiance = vec3(0.0);\n' + THREE.ShaderChunk.lights_fragment_maps);
    patch('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= ambientOcclusion;',
      '/* AO on specular only: contact shading is already in the EXR */');
  };
  m.customProgramCacheKey = () => profile;
  m.userData.directorBakeProfile = profile;
  return m;
}

function validateManifest(m) {
  if (m?.schema !== 1 || m.encoding !== 'linear-srgb-openexr' || m.channel !== 1 || m.flipY !== true ||
      !finite(m.lightMapIntensity) || Math.abs(m.lightMapIntensity - LIGHTMAP_INTENSITY) > 1e-9 ||
      m.bakePass?.join('/') !== 'DIFFUSE/DIRECT/INDIRECT' || !Array.isArray(m.atlases) || !m.atlases.length)
    fail('unrecognized Blender diffuse-transfer manifest');
  positive(m.toneMappingExposure,'toneMappingExposure');
  const ids=new Set(), names=new Set();
  for (const a of m.atlases) {
    if (typeof a.id!=='string' || !a.id || ids.has(a.id) || !a.file?.toLowerCase?.().endsWith('.exr') ||
      !Number.isInteger(a.size) || a.size<2 || !Array.isArray(a.objects) || !a.objects.length) fail('invalid EXR atlas record');
    ids.add(a.id);
    for (const n of a.objects) {
      if (typeof n!=='string' || !n || names.has(n)) fail('invalid or duplicate receiver "' + n + '"');
      names.add(n);
    }
  }
}

function inspectNodes(gltf) {
  const nodes = new Map(), primitiveOwners = new Map(), sections = new Map();
  const associations = gltf.parser.associations;
  // Do not look up runtime names: GLTFLoader sanitizes names, and name
  // collisions can change .name. Keep exact exporter names and semantic extras.
  function visit(o, owner) {
    const assoc = associations.get(o);
    if (assoc?.nodes !== undefined) {
      const definition = gltf.parser.json.nodes[assoc.nodes];
      owner = definition.name;
      if (owner) {
        if (nodes.has(owner)) fail('duplicate exported node "' + owner + '"');
        nodes.set(owner,o);
        o.userData.directorNodeId = owner;
        const id = definition.extras?.atelier_section;
        if (id) {
          if (!sections.has(id)) sections.set(id,[]);
          sections.get(id).push(o);
        }
      }
    }
    if (owner && o.isMesh) {
      if (!primitiveOwners.has(owner)) primitiveOwners.set(owner,[]);
      primitiveOwners.get(owner).push(o);
    }
    for (const c of o.children) visit(c,owner);
  }
  visit(gltf.scene);
  return {nodes, primitiveOwners, sections};
}

function layoutContract(raw) {
  if (!raw) return null;
  if (raw.schema===1 && raw.coordinates==='blender-z-up-metres') return raw;
  if (!raw.views || !Object.keys(raw.views).length || !Array.isArray(raw.lights)) fail('invalid layout schema/coordinates');
  const aspect=raw.aspect ?? 16/9;
  return {
    ...raw,
    schema:1,
    coordinates:'blender-z-up-metres',
    cameras:Object.entries(raw.views).map(([id,v])=>({id, position:v.eye, target:v.target, hfov:v.hfov, aspect:v.aspect??aspect, near:v.near, far:v.far, up:v.up})),
    lights:raw.lights.map(l=>{
      const area=positive(l.width,'Blender area light width')*positive(l.height,'Blender area light height');
      // First-order Lambertian area-source transfer. Retain the supplied watts
      // and expose override for the measured G3 spec/real-time path calibration.
      if (!finite(l.watts) || l.watts<0) fail('invalid Blender area watts for ' + l.name);
      return {id:l.name,type:'area',position:l.eye,target:l.target,colorLinear:l.rgbLinear,width:l.width,height:l.height,
        intensity:l.intensity ?? l.watts/(Math.PI*area), watts:l.watts, up:l.up, roll:l.roll};
    }),
    environment:raw.env ? {file:raw.env,yaw:raw.envYaw ?? 0,intensity:raw.envIntensity ?? 1,position:raw.envPosition} : null
  };
}

function createLayoutLights(layout, root) {
  const lights = new Map();
  if (layout?.lights !== undefined && !Array.isArray(layout.lights)) fail('layout.lights must be an array');
  if (layout?.lights?.some(l => l.type === 'area')) RectAreaLightUniformsLib.init();
  for (const def of layout?.lights ?? []) {
    if (typeof def.id !== 'string' || !def.id || lights.has(def.id)) fail('duplicate or missing light ID');
    const rgb = checked(def.colorLinear, 'linear light RGB');
    if (rgb.some(x=>x<0)) fail('negative light RGB');
    const color = new THREE.Color(...rgb);
    if (!finite(def.intensity) || def.intensity < 0) fail('invalid light intensity: ' + def.id);
    let lamp;
    switch (def.type) {
      case 'area':
        lamp = new THREE.RectAreaLight(color,def.intensity,positive(def.width,'area width'),positive(def.height,'area height'));
        break;
      case 'point':
        lamp = new THREE.PointLight(color,def.intensity,def.distance ?? 0,2);
        break;
      case 'directional':
        lamp = new THREE.DirectionalLight(color,def.intensity);
        lamp.target.position.copy(blenderPoint(def.target));
        root.add(lamp.target);
        break;
      default: fail('unsupported layout light type: ' + def.type);
    }
    lamp.position.copy(blenderPoint(def.position));
    if (def.type==='area') {
      lamp.up.copy(blenderPoint(def.up ?? [0,0,1]));
      lamp.lookAt(blenderPoint(def.target));
      if (def.roll) lamp.rotateZ(THREE.MathUtils.degToRad(def.roll));
    }
    lamp.name = def.id;
    lamp.userData.directorAnalytic = true;
    if (def.watts!==undefined) lamp.userData.blenderWatts=def.watts;
    root.add(lamp);
    lights.set(def.id,lamp);
  }
  return lights;
}

/**
 * Load an exported bundle, no fallback assets. assetBase is a directory relative
 * to document base (or absolute same-origin). Explicit layout opts into a separate
 * JSON file or caller-supplied object; an absent layout uses exported GLTF cameras only.
 */
export async function loadDirectorWorld({assetBase, model='studio.glb', lightmaps='lightmap-manifest.json', layout=null, preparation=null, mipLightmaps=false, onLoad}={}) {
  if (THREE.REVISION !== DIRECTOR_THREE_REVISION) fail('expected Three r187, found r' + THREE.REVISION);
  const start = performance.now();
  const base = localURL(assetBase,document.baseURI);
  if (!new URL(base).pathname.endsWith('/')) fail('assetBase must end in /');
  const layoutURL = typeof layout==='string' ? localURL(layout,base) : base;
  const manifestURL=localURL(lightmaps,base);
  const preparationURL=preparation ? localURL(preparation,base) : null;
  const [rawLayout, manifest, preparationData]=await Promise.all([
    typeof layout==='string' ? json(layoutURL) : layout,
    json(manifestURL),
    preparationURL ? json(preparationURL) : null,
  ]);
  const layoutData=layoutContract(rawLayout);
  if (preparationData && (!preparationData.sourceObjectsByNode || typeof preparationData.sourceObjectsByNode!=='object'))
    fail('missing sourceObjectsByNode in export preparation manifest');
  validateManifest(manifest);
  if (layoutData?.exposure !== undefined) {
    positive(layoutData.exposure, 'rig exposure');
    if (Math.abs(layoutData.exposure-manifest.toneMappingExposure)>1e-8) fail('rig and EXR manifest exposures disagree');
  }

  // Resolve every resource before starting work, so URL errors cannot strand siblings.
  const modelURL=localURL(model,base);
  const atlasURLs=manifest.atlases.map(a=>localURL(a.file,manifestURL));
  const environment=layoutData?.environment ?? null;
  const envURL=environment ? localURL(environment.file,layoutURL) : null;
  const envExt=envURL ? new URL(envURL).pathname.split('.').pop().toLowerCase() : null;
  if (environment && !['hdr','exr'].includes(envExt)) fail('environment probe must be HDR/EXR');

  // Count each URL once, using only observed bytes. Successful decoding does not
  // imply any particular transfer size (including when served from cache).
  const transfers=new Map([modelURL,...atlasURLs,...(envURL ? [envURL] : [])]
    .map(url=>[url,{loaded:0,total:undefined,unreliable:false}]));
  function progress(url, event) {
    const transfer=transfers.get(url);
    if (finite(event.loaded) && event.loaded>=0) transfer.loaded=Math.max(transfer.loaded,event.loaded);
    if (event.lengthComputable && finite(event.total) && event.total>0) {
      if (transfer.total!==undefined && transfer.total!==event.total) transfer.unreliable=true;
      transfer.total=event.total;
    }
    if (transfer.total!==undefined && transfer.loaded>transfer.total) transfer.unreliable=true;
    let completed=0, total=0, known=true;
    for (const t of transfers.values()) {
      completed+=t.loaded;
      if (t.total===undefined || t.unreliable) known=false;
      else total+=t.total;
    }
    onLoad?.({phase:'assets',completed,total:known ? total : undefined,resource:'Ресурсы мастерской'});
  }

  const textures = new Set(), materials = new Set(), geometries = new Set(), atlases = new Map();
  const exrLoader = new EXRLoader();
  let gltf;
  const dispose = () => {
    for (const t of textures) t.dispose();
    for (const m of materials) m.dispose();
    for (const g of geometries) g.dispose();
    gltf?.scene.removeFromParent();
  };

  try {
    // Defer invocation as well as awaiting: synchronous loader failures become
    // observed rejections. Settle all siblings before cleanup, including late successes.
    const modelTask=Promise.resolve().then(async()=>{
      gltf=await new GLTFLoader().loadAsync(modelURL,event=>progress(modelURL,event));
      for (const scene of new Set([gltf.scene,...(gltf.scenes ?? [])])) scene.traverse(o=>{
        if (o.geometry) geometries.add(o.geometry);
        if (o.material) for (const m of [o.material].flat()) {
          if (!m) continue;
          materials.add(m);
          for (const x of Object.values(m)) if (x?.isTexture) textures.add(x);
        }
      });
      return gltf;
    });
    function textureTask(loader,url) {
      return Promise.resolve().then(async()=>{
        const texture=await loader.loadAsync(url,event=>progress(url,event));
        textures.add(texture);
        return texture;
      });
    }
    const atlasTasks=atlasURLs.map(url=>textureTask(exrLoader,url));
    const envTask=envURL ? textureTask(envExt==='hdr' ? new HDRLoader() : exrLoader,envURL) : null;
    const results=await Promise.allSettled([modelTask,...atlasTasks,...(envTask ? [envTask] : [])]);
    const failure=results.find(result=>result.status==='rejected');
    if (failure) throw failure.reason;
    const loadedAtlases=results.slice(1,1+atlasTasks.length).map(result=>result.value);
    const probe=envTask ? results[results.length-1].value : null;
    const {nodes, primitiveOwners, sections}=inspectNodes(gltf);
    const atlasByNode=new Map();
    for (const a of manifest.atlases) for (const name of a.objects) {
      if (!primitiveOwners.get(name)?.length) fail('missing exported receiver mesh "' + name + '"');
      for (const mesh of primitiveOwners.get(name)) {
        const {uv,uv1}=mesh.geometry.attributes;
        if (!uv || !uv1 || uv.count!==uv1.count) fail('missing or malformed UV0/UV1 for "' + name + '"');
      }
      atlasByNode.set(name,a.id);
    }
    for (const [index,a] of manifest.atlases.entries()) {
      const atlas=loadedAtlases[index];
      if (atlas.image.width !== a.size || atlas.image.height !== a.size) fail('atlas dimensions differ: ' + a.id);
      atlas.colorSpace = THREE.LinearSRGBColorSpace;
      atlas.channel = 1;
      atlas.flipY = true;
      if (mipLightmaps) {
        atlas.generateMipmaps=true;
        atlas.minFilter=THREE.LinearMipmapLinearFilter;
      }
      atlas.needsUpdate = true;
      atlases.set(a.id,atlas);
    }

    const bindingCache=new Map();
    for (const [name,id] of atlasByNode) {
      const atlas=atlases.get(id);
      for (const ob of primitiveOwners.get(name)) {
        function bind(original) {
          if (!bindingCache.has(original)) bindingCache.set(original,new Map());
          const assignments=bindingCache.get(original);
          if (!assignments.has(id)) {
            const material=patchMaterial(original,atlas);
            assignments.set(id,material);
            materials.add(material);
          }
          return assignments.get(id);
        }
        ob.material=Array.isArray(ob.material) ? ob.material.map(bind) : bind(ob.material);
      }
    }

    const scene=new THREE.Scene();
    scene.name='Atelier Director World';
    scene.add(gltf.scene);
    const cameraDefs=new Map(), authoredCameras=new Map();
    if (layoutData?.cameras!==undefined && !Array.isArray(layoutData.cameras)) fail('layout.cameras must be an array');
    for (const def of layoutData?.cameras ?? []) {
      if (typeof def.id!=='string' || !def.id || cameraDefs.has(def.id)) fail('duplicate or missing camera ID');
      const cam=createDirectorCamera(def, def.aspect);
      cameraDefs.set(def.id,def);
      authoredCameras.set(def.id,cam);
    }
    for (const [name,o] of nodes) if (o.isCamera && !authoredCameras.has(name)) authoredCameras.set(name,o);

    const trackedLights=new THREE.Group();
    trackedLights.name='Director named analytic lighting';
    scene.add(trackedLights);
    const lights=createLayoutLights(layoutData,trackedLights);
    if (environment) {
      probe.mapping=THREE.EquirectangularReflectionMapping;
      probe.colorSpace=THREE.LinearSRGBColorSpace;
      scene.environment=probe;
      if (environment.position) scene.userData.directorProbeOrigin=blenderPoint(environment.position).toArray();
      scene.environmentIntensity=environment.intensity === 0 ? 0 : positive(environment.intensity ?? 1,'environment intensity');
      if (environment.yaw !== undefined) {
        if (!finite(environment.yaw)) fail('non-finite environment yaw');
        scene.environmentRotation.y=THREE.MathUtils.degToRad(environment.yaw);
      }
    }

    function getCamera(id, aspect) {
      const original=authoredCameras.get(id);
      if (!original) fail('unknown camera "' + id + '"');
      if (aspect === undefined) return original;
      const def=cameraDefs.get(id);
      if (def) return createDirectorCamera(def,aspect);
      if (!original.isPerspectiveCamera) fail('aspect override requires layout for non-perspective camera '+id);
      const exact=original.clone(false);
      original.getWorldPosition(exact.position);
      original.getWorldQuaternion(exact.quaternion);
      const h=original.userData.hfov ?? THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(original.fov)/2)*original.aspect));
      exact.fov=verticalFov(h,aspect);
      exact.aspect=aspect;
      exact.updateProjectionMatrix();
      return exact;
    }

    return {
      scene, model:gltf.scene, gltf, nodes, sections, primitiveOwners, atlasByNode, atlases,
      cameras:authoredCameras, getCamera, lights, layout:layoutData, anchors:layoutData?.anchors??null, manifest,
      sourceObjectsByNode:preparationData?.sourceObjectsByNode??null, dispose,
      measurement:{revision:THREE.REVISION, profile, loadMs:performance.now()-start, nodeCount:nodes.size, atlasCount:atlases.size}
    };
  } catch (e) {
    dispose();
    throw e;
  }
}

export function configureDirectorRenderer(renderer, world) {
  if (!renderer?.isWebGLRenderer) fail('material transfer requires WebGLRenderer');
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.AgXToneMapping;
  renderer.toneMappingExposure=positive(world?.manifest?.toneMappingExposure,'toneMappingExposure');
  return renderer;
}

// Measured at fixed AgX exposure 1 against Blender G2 r3, denoised OIDN atlases.
export const REGISTRATION_PARITY_TUNING=Object.freeze({
  cheapAcrylic:true, singlePassGlass:true, monitorRoughness:.58, monitorReflection:.32,
  bezelReflection:.70, cityReflection:.20, environmentScale:.55, analyticLightScale:.72, skyTail:true
});
// G5 authors the physical far carrier and photographic continuation in Blender.
// Do not run the legacy G4 shader's exact geometry/UV patch on that authored asset.
export const REGISTRATION_G5_TUNING=Object.freeze({...REGISTRATION_PARITY_TUNING,skyTail:false});

/** Explicit room-specific G3 material accommodations; never modify authored GLB bytes.
 * Each option is independent so visual evidence can isolate its effect.
 */
export function tuneRegistrationWorld(world, {
  cheapAcrylic=false, singlePassGlass=false, monitorRoughness=null, monitorReflection=null,
  bezelReflection=null, cityReflection=null, environmentScale=1, analyticLightScale=1, skyTail=false,
}={}) {
  if(world.scene.userData.directorParityTuned) fail('room render tuning was applied twice');
  if (![environmentScale,analyticLightScale].every(x=>finite(x)&&x>=0)) fail('invalid room lighting calibration');
  world.scene.environmentIntensity*=environmentScale;
  for(const light of world.lights.values()) light.intensity*=analyticLightScale;
  world.scene.userData.directorParityTuned=true;
  const tuned=new Set(), tunedGeometry=new Set(), replacements=new Map();
  function tuneNode(id, test, tune){
    const members=world.primitiveOwners.get(id);
    if(!members?.length) fail('render calibration node missing: '+id);
    let matched=false;
    for(const mesh of members){
      function copy(m){
        if(!test(m)) return m;
        matched=true;
        const key=id+':'+m.uuid;
        let clone=replacements.get(key);
        if(!clone){
          clone=m.clone(); tune(clone);
          // Keep the baked-only lighting splice if this profile targets a baked PBR slot.
          clone.onBeforeCompile=m.onBeforeCompile;
          clone.customProgramCacheKey=m.customProgramCacheKey;
          replacements.set(key,clone);tuned.add(clone);
        }
        return clone;
      }
      mesh.material=Array.isArray(mesh.material)?mesh.material.map(copy):copy(mesh.material);
    }
    if(!matched) fail('calibration material missing on '+id);
  }
  function probe(m,intensity){
    if(!world.scene.environment) fail('calibration requires the real environment probe');
    if(!finite(intensity)||intensity<0) fail('invalid material probe intensity');
    m.envMap=world.scene.environment;
    m.envMapIntensity=intensity;
  }
  if(cheapAcrylic) tuneNode('PROP_amber_triangle_real_cutout',m=>m.transmission>0,m=>{
    // A small authentic cutout, unchanged mesh. Thin amber tinted alpha costs a
    // normal transparent draw instead of a second full opaque transmission pass.
    m.transmission=0;
    m.transparent=true;
    m.opacity=.79;
    m.depthWrite=false;
    m.forceSinglePass=true;
    m.roughness=.28;
  });
  if(singlePassGlass) for(const [id] of world.primitiveOwners){
    if(/^AR_(slider_cold_fluted_glass|window_glass_\d+)$/.test(id))
      tuneNode(id,m=>m.transparent,m=>{m.forceSinglePass=true;});
  }
  if(monitorRoughness!==null||monitorReflection!==null) tuneNode('MONITOR_thin_standby_LCD',m=>m.name.includes('Standby polarizer'),m=>{
    if(monitorRoughness!==null) m.roughness=monitorRoughness;
    if(monitorReflection!==null) probe(m,monitorReflection);
  });
  if(bezelReflection!==null) tuneNode('HIT_tablet',m=>/Graphite ceramic chamfer|Black micro-shot PC bezel/.test(m.name),m=>probe(m,bezelReflection));
  if(cityReflection!==null) for(const [id] of world.primitiveOwners){
    if(id.startsWith('CITY_')) tuneNode(id,m=>m.isMeshStandardMaterial,m=>probe(m,cityReflection));
  }
  if(skyTail){
    const id='CITY_05_air_Remote photographic night atmosphere';
    const meshes=world.primitiveOwners.get(id);
    if(meshes?.length!==1 || world.nodes.get(id)?.userData.city_layer!=='05_air') fail('far sky continuation requires the verified remote matte');
    const ob=meshes[0], original=ob.geometry, p=original.attributes.position, uv=original.attributes.uv;
    if(p?.count!==4 || uv?.count!==4 || !ob.material.map || !ob.material.emissiveMap) fail('unexpected remote matte layout');
    const g=original.clone(), pos=g.attributes.position, tex=g.attributes.uv;
    let extended=0;
    for(let i=0;i<4;i++){
      if(Math.abs(p.getZ(i)+72)>.01 || ![0,1].includes(uv.getY(i))) fail('remote matte transformed or UV changed');
      if(p.getX(i)===26 && uv.getX(i)===1){
        // Extend the distant atmospheric carrier only; preserve photographic scale
        // over all preexisting coordinates. Original basis is 74 m per U unit.
        pos.setX(i,78); tex.setX(i,1+52/74); extended++;
      } else if(p.getX(i)!==-48 || uv.getX(i)!==0) fail('unexpected remote matte edge');
    }
    if(extended!==2) fail('expected two vertices at right matte edge');
    pos.needsUpdate=true;tex.needsUpdate=true;g.computeBoundingBox();g.computeBoundingSphere();
    ob.geometry=g;tunedGeometry.add(g);
    const m=ob.material.clone();
    const originalHook=ob.material.onBeforeCompile;
    m.onBeforeCompile=function(shader,renderer){
      originalHook.call(this,shader,renderer);
      // Sample actual open sky at the top-right of the CC0 photo, without
      // mirroring/repeating windows. The continuation stays on this far-depth plane.
      shader.fragmentShader=`
        vec4 atelierAirTail(sampler2D sourceMap, vec2 st) {
          vec4 originalPhoto = texture2D(sourceMap, vec2(min(st.x, 0.9988),st.y));
          vec2 authenticSky = vec2(0.84,clamp(st.y*0.78 + 0.018,0.015,0.163));
          vec4 skyColor = texture2D(sourceMap,authenticSky);
          return mix(originalPhoto,skyColor,smoothstep(0.981,1.023,st.x));
        }
      `+shader.fragmentShader;
      const substitutions=[
        ['map_fragment','texture2D( map, vMapUv )','atelierAirTail( map, vMapUv )'],
        ['emissivemap_fragment','texture2D( emissiveMap, vEmissiveMapUv )','atelierAirTail( emissiveMap, vEmissiveMapUv )']
      ];
      for(const [chunk,sample,repl] of substitutions){
        const directive='#include <'+chunk+'>';
        if(!shader.fragmentShader.includes(directive)||!THREE.ShaderChunk[chunk].includes(sample)) fail('remote matte r187 shader changed');
        shader.fragmentShader=shader.fragmentShader.replace(directive,THREE.ShaderChunk[chunk].replace(sample,repl));
      }
    };
    m.customProgramCacheKey=()=> 'atelier-r187-remote-matte-continuation-v2';
    ob.material=m;tuned.add(m);
    world.scene.userData.directorSkyTail={nodeId:id,from:26,to:78,worldDistance:72,sourceUV:[.981,1.023]};
  }
  const dispose=world.dispose;
  world.dispose=()=>{ for(const m of tuned) m.dispose(); for(const g of tunedGeometry) g.dispose(); dispose(); };
  return world;
}
