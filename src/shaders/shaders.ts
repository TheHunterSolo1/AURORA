export const shadowShader = /* wgsl */ `
struct SceneUniforms {
  model: mat4x4<f32>,
  viewProjection: mat4x4<f32>,
  lightViewProjection: mat4x4<f32>,
  cameraPosition: vec4<f32>,
  lightDirection: vec4<f32>,
  baseColor: vec4<f32>,
  lightColor: vec4<f32>,
  material: vec4<f32>,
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
  cameraPosition: vec4<f32>,
  lightDirection: vec4<f32>,
  baseColor: vec4<f32>,
  lightColor: vec4<f32>,
  material: vec4<f32>,
};
@group(0) @binding(0) var<uniform> scene: SceneUniforms;
@group(0) @binding(1) var shadowMap: texture_depth_2d;
@group(0) @binding(2) var shadowSampler: sampler_comparison;

struct VertexInput {
  @location(0) position: vec3<f32>,
  @location(1) normal: vec3<f32>,
};
struct VertexOutput {
  @builtin(position) clipPosition: vec4<f32>,
  @location(0) worldPosition: vec3<f32>,
  @location(1) worldNormal: vec3<f32>,
  @location(2) shadowPosition: vec4<f32>,
};
@vertex
fn vertexMain(input: VertexInput) -> VertexOutput {
  var output: VertexOutput;
  let world = scene.model * vec4<f32>(input.position, 1.0);
  output.clipPosition = scene.viewProjection * world;
  output.worldPosition = world.xyz;
  output.worldNormal = normalize((scene.model * vec4<f32>(input.normal, 0.0)).xyz);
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
  let bias = max(0.00035 * (1.0 - nDotL), 0.00008);
  return textureSampleCompare(shadowMap, shadowSampler, uv, projected.z - bias);
}
@fragment
fn fragmentMain(input: VertexOutput) -> @location(0) vec4<f32> {
  let n = normalize(input.worldNormal);
  let l = normalize(-scene.lightDirection.xyz);
  let v = normalize(scene.cameraPosition.xyz - input.worldPosition);
  let h = normalize(v + l);
  let nDotL = max(dot(n, l), 0.0);
  let nDotV = max(dot(n, v), 0.001);
  let nDotH = max(dot(n, h), 0.0);
  let hDotV = max(dot(h, v), 0.0);
  let roughness = clamp(scene.material.y, 0.04, 1.0);
  let metallic = clamp(scene.material.x, 0.0, 1.0);
  let base = scene.baseColor.rgb;
  let f0 = mix(vec3<f32>(0.04), base, metallic);
  let fresnel = fresnelSchlick(hDotV, f0);
  let distribution = distributionGGX(nDotH, roughness);
  let geometry = geometrySchlick(nDotV, roughness) * geometrySchlick(nDotL, roughness);
  let specular = distribution * geometry * fresnel / max(4.0 * nDotV * nDotL, 0.001);
  let diffuseWeight = (vec3<f32>(1.0) - fresnel) * (1.0 - metallic);
  let visibility = shadowVisibility(input.shadowPosition, nDotL);
  let direct = (diffuseWeight * base / 3.14159265 + specular) * scene.lightColor.rgb * scene.lightDirection.w * nDotL * visibility;
  let ambient = base * (0.075 + 0.12 * max(n.y, 0.0)) * (1.0 - metallic * 0.65);
  let hdr = direct + ambient;
  let mapped = hdr / (hdr + vec3<f32>(1.0));
  let gamma = pow(max(mapped, vec3<f32>(0.0)), vec3<f32>(1.0 / 2.2));
  return vec4<f32>(gamma, 1.0);
}
`;
