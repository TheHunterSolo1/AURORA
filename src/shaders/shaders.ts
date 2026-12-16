export const shadowShader = /* wgsl */ `
struct SceneUniforms {
  model: mat4x4<f32>,
  viewProjection: mat4x4<f32>,
  lightViewProjection: mat4x4<f32>,
  normalMatrix: mat4x4<f32>,
  cameraPosition: vec4<f32>,
  lightDirection: vec4<f32>,
  baseColor: vec4<f32>,
  lightColor: vec4<f32>,
  material: vec4<f32>,
  emissive: vec4<f32>,
  flags: vec4<f32>,
};
@group(0) @binding(0) var<uniform> scene: SceneUniforms;
struct VertexInput {
  @location(0) position: vec3<f32>,
};
@vertex
fn vertexMain(input: VertexInput) -> @builtin(position) vec4<f32> {
  return scene.lightViewProjection * scene.model * vec4<f32>(input.position, 1.0);
}
`;

export const pbrShader = /* wgsl */ `
struct SceneUniforms {
  model: mat4x4<f32>,
  viewProjection: mat4x4<f32>,
  lightViewProjection: mat4x4<f32>,
  normalMatrix: mat4x4<f32>,
  cameraPosition: vec4<f32>,
  lightDirection: vec4<f32>,
  baseColor: vec4<f32>,
  lightColor: vec4<f32>,
  material: vec4<f32>,
  emissive: vec4<f32>,
  flags: vec4<f32>,
};
@group(0) @binding(0) var<uniform> scene: SceneUniforms;
@group(0) @binding(1) var shadowMap: texture_depth_2d;
@group(0) @binding(2) var shadowSampler: sampler_comparison;
@group(0) @binding(3) var baseColorMap: texture_2d<f32>;
@group(0) @binding(4) var baseColorSampler: sampler;
@group(0) @binding(5) var normalMap: texture_2d<f32>;
@group(0) @binding(6) var normalSampler: sampler;
@group(0) @binding(7) var metallicRoughnessMap: texture_2d<f32>;
@group(0) @binding(8) var metallicRoughnessSampler: sampler;
@group(0) @binding(9) var occlusionMap: texture_2d<f32>;
@group(0) @binding(10) var occlusionSampler: sampler;
@group(0) @binding(11) var emissiveMap: texture_2d<f32>;
@group(0) @binding(12) var emissiveSampler: sampler;
@group(0) @binding(13) var environmentMap: texture_2d<f32>;
@group(0) @binding(14) var environmentSampler: sampler;

struct VertexInput {
  @location(0) position: vec3<f32>,
  @location(1) normal: vec3<f32>,
  @location(2) uv: vec2<f32>,
};
struct VertexOutput {
  @builtin(position) clipPosition: vec4<f32>,
  @location(0) worldPosition: vec3<f32>,
  @location(1) worldNormal: vec3<f32>,
  @location(2) uv: vec2<f32>,
  @location(3) shadowPosition: vec4<f32>,
};
struct FragmentInput {
  @location(0) worldPosition: vec3<f32>,
  @location(1) worldNormal: vec3<f32>,
  @location(2) uv: vec2<f32>,
  @location(3) shadowPosition: vec4<f32>,
  @builtin(front_facing) frontFacing: bool,
};
@vertex
fn vertexMain(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  let world = scene.model * vec4<f32>(input.position, 1.0);
  output.clipPosition = scene.viewProjection * world;
  output.worldPosition = world.xyz;
  output.worldNormal = normalize((scene.normalMatrix * vec4<f32>(input.normal, 0.0)).xyz);
  output.uv = input.uv;
  output.shadowPosition = scene.lightViewProjection * world;
  return output;
}

fn distributionGGX(nDotH: f32, roughness: f32) -> f32 {
  let a = roughness * roughness;
  let a2 = a * a;
  let denominator = nDotH * nDotH * (a2 - 1.0) + 1.0;
  return a2 / max(3.14159265 * denominator * denominator, 0.0001);
}
fn geometrySchlick(nDotV: f32, roughness: f32) -> f32 {
  let k = (roughness + 1.0) * (roughness + 1.0) / 8.0;
  return nDotV / (nDotV * (1.0 - k) + k);
}
fn fresnelSchlick(cosTheta: f32, f0: vec3<f32>) -> vec3<f32> {
  return f0 + (vec3<f32>(1.0) - f0) * pow(1.0 - cosTheta, 5.0);
}
fn shadowVisibility(position: vec4<f32>, nDotL: f32) -> f32 {
  let projected = position.xyz / position.w;
  let uv = vec2<f32>(projected.x * 0.5 + 0.5, 0.5 - projected.y * 0.5);
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 || projected.z < 0.0 || projected.z > 1.0) {
    return 1.0;
  }
  let texel = 1.0 / vec2<f32>(textureDimensions(shadowMap));
  let bias = max(0.00045 * (1.0 - nDotL), 0.00008);
  var visibility = 0.0;
  for (var y = -1; y <= 1; y++) {
    for (var x = -1; x <= 1; x++) {
      visibility += textureSampleCompare(shadowMap, shadowSampler, uv + vec2<f32>(f32(x), f32(y)) * texel, projected.z - bias);
    }
  }
  return visibility / 9.0;
}
fn mappedNormal(normal: vec3<f32>, position: vec3<f32>, uv: vec2<f32>) -> vec3<f32> {
  let mapNormal = textureSample(normalMap, normalSampler, uv).xyz * 2.0 - 1.0;
  let n = normalize(normal);
  let dp1 = dpdx(position);
  let dp2 = dpdy(position);
  let duv1 = dpdx(uv);
  let duv2 = dpdy(uv);
  let tangent = normalize(dp1 * duv2.y - dp2 * duv1.y);
  let bitangent = normalize(-dp1 * duv2.x + dp2 * duv1.x);
  let scaleNormal = vec3<f32>(mapNormal.xy * scene.material.w, mapNormal.z);
  return normalize(mat3x3<f32>(tangent, bitangent, n) * scaleNormal);
}
fn environmentUv(direction: vec3<f32>) -> vec2<f32> {
  let d = normalize(direction);
  return vec2<f32>(atan2(d.z, d.x) / 6.2831853 + 0.5, acos(clamp(d.y, -1.0, 1.0)) / 3.14159265);
}
fn toneMap(color: vec3<f32>) -> vec3<f32> {
  let mapped = clamp((color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14), vec3<f32>(0.0), vec3<f32>(1.0));
  return pow(mapped, vec3<f32>(1.0 / 2.2));
}
@fragment
fn fragmentMain(input: FragmentInput) -> @location(0) vec4<f32> {
  let baseSample = textureSample(baseColorMap, baseColorSampler, input.uv);
  let base = scene.baseColor.rgb * baseSample.rgb;
  let alpha = scene.baseColor.a * baseSample.a;
  if (scene.flags.x > 0.5 && scene.flags.x < 1.5 && alpha < scene.emissive.a) {
    discard;
  }
  var n = normalize(input.worldNormal);
  if (!input.frontFacing && scene.flags.w > 0.5) {
    n = -n;
  }
  if (scene.flags.y > 0.5) {
    n = mappedNormal(n, input.worldPosition, input.uv);
  }
  let l = normalize(-scene.lightDirection.xyz);
  let v = normalize(scene.cameraPosition.xyz - input.worldPosition);
  let h = normalize(v + l);
  let nDotL = max(dot(n, l), 0.0);
  let nDotV = max(dot(n, v), 0.001);
  let nDotH = max(dot(n, h), 0.0);
  let hDotV = max(dot(h, v), 0.0);
  let mrSample = textureSample(metallicRoughnessMap, metallicRoughnessSampler, input.uv);
  let roughness = clamp(scene.material.y * mrSample.g, 0.04, 1.0);
  let metallic = clamp(scene.material.x * mrSample.b, 0.0, 1.0);
  let f0 = mix(vec3<f32>(0.04), base, metallic);
  let fresnel = fresnelSchlick(hDotV, f0);
  let distribution = distributionGGX(nDotH, roughness);
  let geometry = geometrySchlick(nDotV, roughness) * geometrySchlick(nDotL, roughness);
  let specular = distribution * geometry * fresnel / max(4.0 * nDotV * nDotL, 0.001);
  let diffuseWeight = (vec3<f32>(1.0) - fresnel) * (1.0 - metallic);
  let visibility = shadowVisibility(input.shadowPosition, nDotL);
  let direct = (diffuseWeight * base / 3.14159265 + specular) * scene.lightColor.rgb * scene.lightDirection.w * nDotL * visibility;
  let ao = mix(1.0, textureSample(occlusionMap, occlusionSampler, input.uv).r, scene.material.z);
  let reflection = reflect(-v, n);
  let environment = textureSampleLevel(
    environmentMap,
    environmentSampler,
    environmentUv(reflection),
    roughness * f32(textureNumLevels(environmentMap) - 1u),
  ).rgb;
  let ambient = (base * (0.075 + 0.12 * max(n.y, 0.0)) * (1.0 - metallic * 0.65) + environment * fresnelSchlick(nDotV, f0) * scene.flags.z) * ao;
  let emissive = scene.emissive.rgb * textureSample(emissiveMap, emissiveSampler, input.uv).rgb;
  let mapped = toneMap(direct + ambient + emissive);
  let outputAlpha = select(1.0, alpha, scene.flags.x > 1.5);
  return vec4<f32>(mapped, outputAlpha);
}
`;

export const mipmapShader = /* wgsl */ `
@group(0) @binding(0) var sourceTexture: texture_2d<f32>;
@group(0) @binding(1) var sourceSampler: sampler;
@vertex
fn vertexMain(@builtin(vertex_index) index: u32) -> @builtin(position) vec4<f32> {
  var positions = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
  return vec4<f32>(positions[index], 0.0, 1.0);
}
@fragment
fn fragmentMain(@builtin(position) position: vec4<f32>) -> @location(0) vec4<f32> {
  let dimensions = max(textureDimensions(sourceTexture) / 2u, vec2<u32>(1u));
  let uv = position.xy / vec2<f32>(dimensions);
  return textureSampleLevel(sourceTexture, sourceSampler, uv, 0.0);
}
`;
