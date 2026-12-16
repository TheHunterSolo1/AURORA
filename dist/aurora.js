// src/core/math.ts
function identity() {
	return new Float32Array([
		1,
		0,
		0,
		0,
		0,
		1,
		0,
		0,
		0,
		0,
		1,
		0,
		0,
		0,
		0,
		1
	]);
}
function multiply(a, b) {
	const out = /* @__PURE__ */ new Float32Array(16);
	for (let column = 0; column < 4; column++) for (let row = 0; row < 4; row++) out[column * 4 + row] = a[row] * b[column * 4] + a[4 + row] * b[column * 4 + 1] + a[8 + row] * b[column * 4 + 2] + a[12 + row] * b[column * 4 + 3];
	return out;
}
function normalMatrix(matrix) {
	const a = matrix[0], b = matrix[4], c = matrix[8];
	const d = matrix[1], e = matrix[5], f = matrix[9];
	const g = matrix[2], h = matrix[6], i = matrix[10];
	const A = e * i - f * h;
	const B = f * g - d * i;
	const C = d * h - e * g;
	const determinant = a * A + b * B + c * C;
	if (determinant === 0 || !Number.isFinite(determinant)) throw new RangeError("Cannot calculate a normal matrix for a singular transform.");
	const inverse = 1 / determinant;
	return new Float32Array([
		A * inverse,
		(c * h - b * i) * inverse,
		(b * f - c * e) * inverse,
		0,
		B * inverse,
		(a * i - c * g) * inverse,
		(c * d - a * f) * inverse,
		0,
		C * inverse,
		(b * g - a * h) * inverse,
		(a * e - b * d) * inverse,
		0,
		0,
		0,
		0,
		1
	]);
}
function composeTransform(translation = [
	0,
	0,
	0
], rotation = [
	0,
	0,
	0,
	1
], scale = [
	1,
	1,
	1
]) {
	if (![
		...translation,
		...rotation,
		...scale
	].every(Number.isFinite)) throw new TypeError("Transform components must be finite.");
	const rotationLength = Math.hypot(...rotation);
	if (rotationLength === 0) throw new RangeError("Transform rotation quaternion cannot be zero.");
	const [x, y, z, w] = rotation.map((component) => component / rotationLength);
	const [sx, sy, sz] = scale;
	return new Float32Array([
		(1 - 2 * (y * y + z * z)) * sx,
		2 * (x * y + z * w) * sx,
		2 * (x * z - y * w) * sx,
		0,
		2 * (x * y - z * w) * sy,
		(1 - 2 * (x * x + z * z)) * sy,
		2 * (y * z + x * w) * sy,
		0,
		2 * (x * z + y * w) * sz,
		2 * (y * z - x * w) * sz,
		(1 - 2 * (x * x + y * y)) * sz,
		0,
		translation[0],
		translation[1],
		translation[2],
		1
	]);
}
function perspective(fov, aspect, near, far) {
	const f = 1 / Math.tan(fov / 2);
	const range = 1 / (near - far);
	return new Float32Array([
		f / aspect,
		0,
		0,
		0,
		0,
		f,
		0,
		0,
		0,
		0,
		far * range,
		-1,
		0,
		0,
		near * far * range,
		0
	]);
}
function lookAt(eye, target, up) {
	const z = normalize$2([
		eye[0] - target[0],
		eye[1] - target[1],
		eye[2] - target[2]
	]);
	const x = normalize$2(cross$1(up, z));
	const y = cross$1(z, x);
	return new Float32Array([
		x[0],
		y[0],
		z[0],
		0,
		x[1],
		y[1],
		z[1],
		0,
		x[2],
		y[2],
		z[2],
		0,
		-dot(x, eye),
		-dot(y, eye),
		-dot(z, eye),
		1
	]);
}
function orthographic(left, right, bottom, top, near, far) {
	return new Float32Array([
		2 / (right - left),
		0,
		0,
		0,
		0,
		2 / (top - bottom),
		0,
		0,
		0,
		0,
		1 / (near - far),
		0,
		-(right + left) / (right - left),
		-(top + bottom) / (top - bottom),
		near / (near - far),
		1
	]);
}
function dot(a, b) {
	return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross$1(a, b) {
	return [
		a[1] * b[2] - a[2] * b[1],
		a[2] * b[0] - a[0] * b[2],
		a[0] * b[1] - a[1] * b[0]
	];
}
function normalize$2(v) {
	const length = Math.hypot(v[0], v[1], v[2]) || 1;
	return [
		v[0] / length,
		v[1] / length,
		v[2] / length
	];
}
// src/geometry/geometry.ts
function validateGeometry(input) {
	if (input.positions.length === 0 || input.positions.length % 3 !== 0) throw new RangeError("Geometry positions must contain a non-empty multiple of three components.");
	if (input.indices.length === 0 || input.indices.length % 3 !== 0) throw new RangeError("Geometry indices must contain a non-empty multiple of three values.");
	const positions = finiteArray(input.positions, "positions");
	const vertexCount = positions.length / 3;
	const indices = new Uint32Array(input.indices.length);
	for (let i = 0; i < input.indices.length; i++) {
		const index = input.indices[i];
		if (!Number.isInteger(index) || index < 0 || index >= vertexCount) throw new RangeError(`Geometry index ${i} has out-of-range value ${index}.`);
		indices[i] = index;
	}
	for (let i = 0; i < indices.length; i += 3) {
		const a = indices[i] * 3;
		const b = indices[i + 1] * 3;
		const c = indices[i + 2] * 3;
		const ab = [
			positions[b] - positions[a],
			positions[b + 1] - positions[a + 1],
			positions[b + 2] - positions[a + 2]
		];
		const ac = [
			positions[c] - positions[a],
			positions[c + 1] - positions[a + 1],
			positions[c + 2] - positions[a + 2]
		];
		if (Math.hypot(...cross(ab, ac)) === 0) throw new RangeError(`Geometry triangle ${i / 3} is degenerate.`);
	}
	const normals = input.normals ? finiteArray(input.normals, "normals") : generateNormals(positions, indices);
	if (normals.length !== vertexCount * 3) throw new RangeError(`Geometry normals must have ${vertexCount * 3} components; received ${normals.length}.`);
	for (let i = 0; i < normals.length; i += 3) {
		const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
		if (length === 0) throw new RangeError(`Geometry normal at vertex ${i / 3} has zero length.`);
		normals[i] /= length;
		normals[i + 1] /= length;
		normals[i + 2] /= length;
	}
	const uvs = input.uvs ? finiteArray(input.uvs, "uvs") : generatePlanarUVs(positions);
	if (uvs.length !== vertexCount * 2) throw new RangeError(`Geometry UVs must have ${vertexCount * 2} components; received ${uvs.length}.`);
	return {
		positions,
		normals,
		uvs,
		indices
	};
}
function createCustomGeometry(input) {
	return validateGeometry(input);
}
function createTorusKnot(options = {}) {
	const majorRadius = positive(options.majorRadius ?? 1, "majorRadius");
	const tubeRadius = positive(options.tubeRadius ?? .24, "tubeRadius");
	const segments = segmentCount(options.segments ?? 320, 12, "segments");
	const radialSegments = segmentCount(options.radialSegments ?? 20, 6, "radialSegments");
	assertVertexBudget((segments + 1) * (radialSegments + 1));
	const p = positive(options.p ?? 2, "p");
	const q = positive(options.q ?? 3, "q");
	const positions = new Float32Array((segments + 1) * (radialSegments + 1) * 3);
	const normals = new Float32Array(positions.length);
	const uvs = new Float32Array((segments + 1) * (radialSegments + 1) * 2);
	const indices = new Uint32Array(segments * radialSegments * 6);
	const pointAt = (t) => {
		const radial = majorRadius * (1 + .28 * Math.cos(q * t));
		return [
			radial * Math.cos(p * t),
			majorRadius * .28 * Math.sin(q * t),
			radial * Math.sin(p * t)
		];
	};
	for (let i = 0; i <= segments; i++) {
		const u = i / segments;
		const t = u * Math.PI * 2;
		const center = pointAt(t);
		const tangent = normalize$1(subtract(pointAt(t + .001), center));
		const normalAxis = normalize$1(cross(tangent, Math.abs(tangent[1]) > .92 ? [
			1,
			0,
			0
		] : [
			0,
			1,
			0
		]));
		const binormal = normalize$1(cross(tangent, normalAxis));
		for (let j = 0; j <= radialSegments; j++) {
			const v = j / radialSegments;
			const angle = v * Math.PI * 2;
			const normal = normalize$1(add(scale(normalAxis, Math.cos(angle)), scale(binormal, Math.sin(angle))));
			const vertex = i * (radialSegments + 1) + j;
			positions.set(add(center, scale(normal, tubeRadius)), vertex * 3);
			normals.set(normal, vertex * 3);
			uvs.set([u, v], vertex * 2);
			if (i < segments && j < radialSegments) {
				const a = vertex;
				const b = vertex + radialSegments + 1;
				indices.set([
					a,
					a + 1,
					b,
					b,
					a + 1,
					b + 1
				], (i * radialSegments + j) * 6);
			}
		}
	}
	return {
		positions,
		normals,
		uvs,
		indices
	};
}
function createPlane(size = 20) {
	const h = positive(size, "size") / 2;
	return {
		positions: new Float32Array([
			-h,
			0,
			-h,
			h,
			0,
			-h,
			h,
			0,
			h,
			-h,
			0,
			h
		]),
		normals: new Float32Array([
			0,
			1,
			0,
			0,
			1,
			0,
			0,
			1,
			0,
			0,
			1,
			0
		]),
		uvs: new Float32Array([
			0,
			0,
			1,
			0,
			1,
			1,
			0,
			1
		]),
		indices: new Uint32Array([
			0,
			2,
			1,
			0,
			3,
			2
		])
	};
}
function createBox(options = {}) {
	const x = positive(options.width ?? 1, "width") / 2;
	const y = positive(options.height ?? 1, "height") / 2;
	const z = positive(options.depth ?? 1, "depth") / 2;
	const positions = [];
	const normals = [];
	const uvs = [];
	const indices = [];
	const faces = [
		[
			[
				-x,
				-y,
				z
			],
			[
				x,
				-y,
				z
			],
			[
				x,
				y,
				z
			],
			[
				-x,
				y,
				z
			],
			[
				0,
				0,
				1
			]
		],
		[
			[
				x,
				-y,
				-z
			],
			[
				-x,
				-y,
				-z
			],
			[
				-x,
				y,
				-z
			],
			[
				x,
				y,
				-z
			],
			[
				0,
				0,
				-1
			]
		],
		[
			[
				x,
				-y,
				z
			],
			[
				x,
				-y,
				-z
			],
			[
				x,
				y,
				-z
			],
			[
				x,
				y,
				z
			],
			[
				1,
				0,
				0
			]
		],
		[
			[
				-x,
				-y,
				-z
			],
			[
				-x,
				-y,
				z
			],
			[
				-x,
				y,
				z
			],
			[
				-x,
				y,
				-z
			],
			[
				-1,
				0,
				0
			]
		],
		[
			[
				-x,
				y,
				z
			],
			[
				x,
				y,
				z
			],
			[
				x,
				y,
				-z
			],
			[
				-x,
				y,
				-z
			],
			[
				0,
				1,
				0
			]
		],
		[
			[
				-x,
				-y,
				-z
			],
			[
				x,
				-y,
				-z
			],
			[
				x,
				-y,
				z
			],
			[
				-x,
				-y,
				z
			],
			[
				0,
				-1,
				0
			]
		]
	];
	for (const [a, b, c, d, normal] of faces) {
		const base = positions.length / 3;
		positions.push(...a, ...b, ...c, ...d);
		for (let i = 0; i < 4; i++) normals.push(...normal);
		uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
		indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
	}
	return {
		positions: new Float32Array(positions),
		normals: new Float32Array(normals),
		uvs: new Float32Array(uvs),
		indices: new Uint32Array(indices)
	};
}
function createSphere(options = {}) {
	const radius = positive(options.radius ?? 1, "radius");
	const uSegments = segmentCount(options.segments ?? 48, 3, "segments");
	const vSegments = segmentCount(options.heightSegments ?? 24, 2, "heightSegments");
	assertVertexBudget(2 + (vSegments - 1) * (uSegments + 1));
	const positions = [
		0,
		radius,
		0
	];
	const normals = [
		0,
		1,
		0
	];
	const uvs = [.5, 0];
	const indices = [];
	for (let y = 1; y < vSegments; y++) {
		const v = y / vSegments;
		const phi = v * Math.PI;
		for (let x = 0; x <= uSegments; x++) {
			const u = x / uSegments;
			const theta = u * Math.PI * 2;
			const normal = [
				Math.sin(phi) * Math.cos(theta),
				Math.cos(phi),
				Math.sin(phi) * Math.sin(theta)
			];
			positions.push(...scale(normal, radius));
			normals.push(...normal);
			uvs.push(u, v);
		}
	}
	const bottom = positions.length / 3;
	positions.push(0, -radius, 0);
	normals.push(0, -1, 0);
	uvs.push(.5, 1);
	const firstRing = 1;
	const lastRing = firstRing + (vSegments - 2) * (uSegments + 1);
	for (let x = 0; x < uSegments; x++) {
		indices.push(0, firstRing + x + 1, firstRing + x);
		for (let y = 0; y < vSegments - 2; y++) {
			const a = firstRing + y * (uSegments + 1) + x;
			const b = a + uSegments + 1;
			indices.push(a, a + 1, b, b, a + 1, b + 1);
		}
		indices.push(lastRing + x, lastRing + x + 1, bottom);
	}
	return {
		positions: new Float32Array(positions),
		normals: new Float32Array(normals),
		uvs: new Float32Array(uvs),
		indices: new Uint32Array(indices)
	};
}
function createCylinder(options = {}) {
	return createRadialSolid({
		topRadius: positive(options.topRadius ?? options.radius ?? 1, "topRadius"),
		bottomRadius: positive(options.bottomRadius ?? options.radius ?? 1, "bottomRadius"),
		height: positive(options.height ?? 2, "height"),
		radialSegments: options.radialSegments ?? 32,
		heightSegments: options.heightSegments ?? 1
	});
}
function createCone(options = {}) {
	return createRadialSolid({
		topRadius: 0,
		bottomRadius: positive(options.radius ?? 1, "radius"),
		height: positive(options.height ?? 2, "height"),
		radialSegments: options.radialSegments ?? 32,
		heightSegments: options.heightSegments ?? 1
	});
}
function createTorus(options = {}) {
	const major = positive(options.majorRadius ?? 1, "majorRadius");
	const tube = positive(options.tubeRadius ?? .25, "tubeRadius");
	return createParametricSurface((u, v) => {
		const theta = u * Math.PI * 2;
		const phi = v * Math.PI * 2;
		const ring = major + tube * Math.cos(phi);
		return [
			ring * Math.cos(theta),
			tube * Math.sin(phi),
			ring * Math.sin(theta)
		];
	}, {
		uSegments: segmentCount(options.tubularSegments ?? 64, 3, "tubularSegments"),
		vSegments: segmentCount(options.radialSegments ?? 16, 3, "radialSegments")
	});
}
function createParametricSurface(evaluate, options = {}) {
	if (typeof evaluate !== "function") throw new TypeError("Parametric surface evaluator must be a function.");
	const uSegments = segmentCount(options.uSegments ?? 32, 1, "uSegments");
	const vSegments = segmentCount(options.vSegments ?? 16, 1, "vSegments");
	assertVertexBudget((uSegments + 1) * (vSegments + 1));
	const positions = new Float32Array((uSegments + 1) * (vSegments + 1) * 3);
	const uvs = new Float32Array((uSegments + 1) * (vSegments + 1) * 2);
	const indices = new Uint32Array(uSegments * vSegments * 6);
	for (let y = 0; y <= vSegments; y++) for (let x = 0; x <= uSegments; x++) {
		const u = x / uSegments;
		const v = y / vSegments;
		const point = evaluate(u, v);
		if (point.length !== 3 || point.some((value) => !Number.isFinite(value))) throw new TypeError(`Parametric surface returned an invalid point at (${u}, ${v}).`);
		const vertex = y * (uSegments + 1) + x;
		positions.set(point, vertex * 3);
		uvs.set([u, v], vertex * 2);
		if (x < uSegments && y < vSegments) {
			const a = vertex;
			const b = vertex + uSegments + 1;
			indices.set([
				a,
				a + 1,
				b,
				b,
				a + 1,
				b + 1
			], (y * uSegments + x) * 6);
		}
	}
	return validateGeometry({
		positions,
		indices,
		uvs
	});
}
function createRadialSolid(options) {
	const radialSegments = segmentCount(options.radialSegments, 3, "radialSegments");
	const heightSegments = segmentCount(options.heightSegments, 1, "heightSegments");
	assertVertexBudget((options.topRadius === 0 ? heightSegments * (radialSegments + 1) + radialSegments : (heightSegments + 1) * (radialSegments + 1)) + ((options.bottomRadius > 0 ? radialSegments + 2 : 0) + (options.topRadius > 0 ? radialSegments + 2 : 0)));
	const positions = [];
	const normals = [];
	const uvs = [];
	const indices = [];
	const slope = (options.bottomRadius - options.topRadius) / options.height;
	if (options.topRadius === 0) {
		for (let y = 0; y < heightSegments; y++) {
			const v = y / heightSegments;
			const radius = options.bottomRadius * (1 - v);
			for (let x = 0; x <= radialSegments; x++) {
				const u = x / radialSegments;
				const angle = u * Math.PI * 2;
				const normal = normalize$1([
					Math.cos(angle),
					slope,
					Math.sin(angle)
				]);
				positions.push(radius * Math.cos(angle), (v - .5) * options.height, radius * Math.sin(angle));
				normals.push(...normal);
				uvs.push(u, 1 - v);
			}
		}
		for (let y = 0; y < heightSegments; y++) for (let x = 0; x < radialSegments; x++) {
			const a = y * (radialSegments + 1) + x;
			if (y < heightSegments - 1) {
				const b = a + radialSegments + 1;
				indices.push(a, b, a + 1, b, b + 1, a + 1);
			} else {
				const angle = (x + .5) / radialSegments * Math.PI * 2;
				const apex = positions.length / 3;
				positions.push(0, options.height / 2, 0);
				normals.push(...normalize$1([
					Math.cos(angle),
					slope,
					Math.sin(angle)
				]));
				uvs.push((x + .5) / radialSegments, 0);
				indices.push(a, apex, a + 1);
			}
		}
		appendCap(-options.height / 2, options.bottomRadius, radialSegments, false, positions, normals, uvs, indices);
		return validateGeometry({
			positions,
			normals,
			uvs,
			indices
		});
	}
	for (let y = 0; y <= heightSegments; y++) {
		const v = y / heightSegments;
		const radius = options.bottomRadius + (options.topRadius - options.bottomRadius) * v;
		for (let x = 0; x <= radialSegments; x++) {
			const u = x / radialSegments;
			const angle = u * Math.PI * 2;
			const normal = normalize$1([
				Math.cos(angle),
				slope,
				Math.sin(angle)
			]);
			positions.push(radius * Math.cos(angle), (v - .5) * options.height, radius * Math.sin(angle));
			normals.push(...normal);
			uvs.push(u, 1 - v);
			if (y < heightSegments && x < radialSegments) {
				const a = y * (radialSegments + 1) + x;
				const b = a + radialSegments + 1;
				indices.push(a, b, a + 1, b, b + 1, a + 1);
			}
		}
	}
	if (options.bottomRadius > 0) appendCap(-options.height / 2, options.bottomRadius, radialSegments, false, positions, normals, uvs, indices);
	if (options.topRadius > 0) appendCap(options.height / 2, options.topRadius, radialSegments, true, positions, normals, uvs, indices);
	return validateGeometry({
		positions,
		normals,
		uvs,
		indices
	});
}
function appendCap(y, radius, segments, top, positions, normals, uvs, indices) {
	const center = positions.length / 3;
	positions.push(0, y, 0);
	normals.push(0, top ? 1 : -1, 0);
	uvs.push(.5, .5);
	const rim = positions.length / 3;
	for (let i = 0; i <= segments; i++) {
		const angle = i / segments * Math.PI * 2;
		const x = Math.cos(angle);
		const z = Math.sin(angle);
		positions.push(x * radius, y, z * radius);
		normals.push(0, top ? 1 : -1, 0);
		uvs.push(x * .5 + .5, z * .5 + .5);
		if (i < segments) {
			if (top) indices.push(center, rim + i + 1, rim + i);
			else indices.push(center, rim + i, rim + i + 1);
		}
	}
}
function finiteArray(values, label) {
	const result = new Float32Array(values.length);
	for (let i = 0; i < values.length; i++) {
		const value = values[i];
		if (!Number.isFinite(value)) throw new TypeError(`Geometry ${label} component ${i} is not finite.`);
		result[i] = value;
	}
	return result;
}
function generateNormals(positions, indices) {
	const normals = new Float32Array(positions.length);
	for (let i = 0; i < indices.length; i += 3) {
		const a = indices[i] * 3;
		const b = indices[i + 1] * 3;
		const c = indices[i + 2] * 3;
		const normal = cross([
			positions[b] - positions[a],
			positions[b + 1] - positions[a + 1],
			positions[b + 2] - positions[a + 2]
		], [
			positions[c] - positions[a],
			positions[c + 1] - positions[a + 1],
			positions[c + 2] - positions[a + 2]
		]);
		if (Math.hypot(...normal) === 0) throw new RangeError(`Geometry triangle ${i / 3} is degenerate.`);
		for (const index of [
			a,
			b,
			c
		]) {
			normals[index] += normal[0];
			normals[index + 1] += normal[1];
			normals[index + 2] += normal[2];
		}
	}
	for (let i = 0; i < normals.length; i += 3) {
		const normal = normalize$1([
			normals[i],
			normals[i + 1],
			normals[i + 2]
		]);
		normals.set(normal, i);
	}
	return normals;
}
function generatePlanarUVs(positions) {
	const mins = [
		1e400,
		1e400,
		1e400
	];
	const maxs = [
		-1e400,
		-1e400,
		-1e400
	];
	for (let i = 0; i < positions.length; i += 3) for (let axis = 0; axis < 3; axis++) {
		mins[axis] = Math.min(mins[axis], positions[i + axis]);
		maxs[axis] = Math.max(maxs[axis], positions[i + axis]);
	}
	const extents = maxs.map((max, axis) => max - mins[axis]);
	const axes = extents[0] >= extents[1] && extents[0] >= extents[2] ? [1, 2] : extents[1] >= extents[2] ? [0, 2] : [0, 1];
	const uv = new Float32Array(positions.length / 3 * 2);
	for (let i = 0; i < positions.length / 3; i++) for (let component = 0; component < 2; component++) {
		const axis = axes[component];
		const extent = extents[axis] || 1;
		uv[i * 2 + component] = (positions[i * 3 + axis] - mins[axis]) / extent;
	}
	return uv;
}
function cross(a, b) {
	return [
		a[1] * b[2] - a[2] * b[1],
		a[2] * b[0] - a[0] * b[2],
		a[0] * b[1] - a[1] * b[0]
	];
}
function add(a, b) {
	return [
		a[0] + b[0],
		a[1] + b[1],
		a[2] + b[2]
	];
}
function subtract(a, b) {
	return [
		a[0] - b[0],
		a[1] - b[1],
		a[2] - b[2]
	];
}
function scale(v, factor) {
	return [
		v[0] * factor,
		v[1] * factor,
		v[2] * factor
	];
}
function normalize$1(v) {
	const length = Math.hypot(v[0], v[1], v[2]) || 1;
	return [
		v[0] / length,
		v[1] / length,
		v[2] / length
	];
}
function positive(value, label) {
	if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${label} must be a finite positive number.`);
	return value;
}
function segmentCount(value, minimum, label) {
	if (!Number.isInteger(value) || value < minimum || value > 4096) throw new RangeError(`${label} must be an integer between ${minimum} and 4096.`);
	return value;
}
function assertVertexBudget(count) {
	if (count > 1e6) throw new RangeError("Procedural geometry exceeds AURORA's one-million-vertex safety limit.");
}
// src/materials/material.ts
var Material = class {
	name = "";
	color;
	opacity;
	metallic;
	roughness;
	emissive;
	aoStrength;
	normalScale;
	alphaMode;
	alphaCutoff;
	doubleSided;
	baseColorTexture;
	normalTexture;
	metallicRoughnessTexture;
	occlusionTexture;
	emissiveTexture;
	constructor(options = {}) {
		const color = parseColor(options.baseColor ?? "#b7c9dd");
		this.color = color.rgb;
		this.opacity = clamp(options.opacity ?? color.alpha, 0, 1);
		this.metallic = clamp(options.metallic ?? .72, 0, 1);
		this.roughness = clamp(options.roughness ?? .28, .04, 1);
		this.emissive = options.emissive ?? [
			0,
			0,
			0
		];
		this.aoStrength = clamp(options.aoStrength ?? 1, 0, 1);
		this.normalScale = options.normalScale ?? 1;
		this.alphaMode = options.alphaMode ?? "opaque";
		this.alphaCutoff = clamp(options.alphaCutoff ?? .5, 0, 1);
		this.doubleSided = options.doubleSided ?? false;
		this.baseColorTexture = options.baseColorTexture;
		this.normalTexture = options.normalTexture;
		this.metallicRoughnessTexture = options.metallicRoughnessTexture;
		this.occlusionTexture = options.occlusionTexture;
		this.emissiveTexture = options.emissiveTexture;
		if (![...this.emissive, this.normalScale].every(Number.isFinite)) throw new TypeError("Emissive color and normal scale must be finite.");
		if (![
			"opaque",
			"mask",
			"blend"
		].includes(this.alphaMode)) throw new TypeError(`Invalid alphaMode "${this.alphaMode}".`);
	}
};
var SceneNode = class {
	transform = identity();
	children = [];
	parent;
	name = "";
	add(child) {
		if (child === this || isAncestor(child, this)) throw new TypeError("Scene hierarchy cannot contain cycles.");
		child.parent?.remove(child);
		child.parent = this;
		this.children.push(child);
		return this;
	}
	remove(child) {
		const index = this.children.indexOf(child);
		if (index >= 0) {
			this.children.splice(index, 1);
			child.parent = void 0;
		}
		return this;
	}
};
var Mesh = class extends SceneNode {
	material = new Material();
	modelMatrix = this.transform;
	geometry;
	geometryRevision = 0;
	constructor(geometry) {
		super();
		this.geometry = validateGeometry(geometry);
	}
	updateGeometry(geometry) {
		this.geometry = validateGeometry(geometry);
		this.geometryRevision++;
	}
};
function isAncestor(candidate, node) {
	for (let current = node; current; current = current.parent) if (current === candidate) return true;
	return false;
}
function parseColor(color) {
	if (typeof color !== "string") {
		if (color.length !== 4 || ![...color].every(Number.isFinite)) throw new TypeError("baseColor must be a four-component finite color.");
		return {
			rgb: [
				clamp(color[0], 0, 1),
				clamp(color[1], 0, 1),
				clamp(color[2], 0, 1)
			],
			alpha: clamp(color[3], 0, 1)
		};
	}
	const value = color.replace("#", "");
	if (!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) throw new TypeError(`Invalid baseColor "${color}". Use a 3- or 6-digit hex color.`);
	const full = value.length === 3 ? [...value].map((c) => c + c).join("") : value;
	return {
		rgb: [
			0,
			2,
			4
		].map((offset) => {
			const channel = parseInt(full.slice(offset, offset + 2), 16) / 255;
			return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
		}),
		alpha: 1
	};
}
function clamp(value, min, max) {
	if (!Number.isFinite(value)) throw new TypeError("Material factors must be finite numbers.");
	return Math.min(max, Math.max(min, value));
}
// src/core/scene.ts
var Scene = class {
	nodes = [];
	add(node) {
		node.parent?.remove(node);
		const currentIndex = this.nodes.indexOf(node);
		if (currentIndex >= 0) this.nodes.splice(currentIndex, 1);
		this.nodes.push(node);
		return this;
	}
	remove(node) {
		const index = this.nodes.indexOf(node);
		if (index >= 0) this.nodes.splice(index, 1);
		else node.parent?.remove(node);
		return this;
	}
	get meshes() {
		return this.getMeshTransforms().map(({ mesh }) => mesh);
	}
	getMeshTransforms() {
		const result = [];
		const visit = (node, parentMatrix) => {
			const worldMatrix = multiply(parentMatrix, node.transform);
			if (node instanceof Mesh) result.push({
				mesh: node,
				worldMatrix
			});
			for (const child of node.children) visit(child, worldMatrix);
		};
		const root = new Float32Array([
			1,
			0,
			0,
			0,
			0,
			1,
			0,
			0,
			0,
			0,
			1,
			0,
			0,
			0,
			0,
			1
		]);
		for (const node of this.nodes) visit(node, root);
		return result;
	}
};
var Camera = class {
	position;
	target;
	fov;
	near;
	far;
	constructor(options = {}) {
		this.position = options.position ?? [
			3.4,
			2.6,
			4.5
		];
		this.target = options.target ?? [
			0,
			.2,
			0
		];
		this.fov = options.fov ?? Math.PI / 4;
		this.near = options.near ?? .1;
		this.far = options.far ?? 100;
	}
	viewProjection(aspect) {
		return multiplyMatrices(perspective(this.fov, aspect, this.near, this.far), lookAt(this.position, this.target, [
			0,
			1,
			0
		]));
	}
};
function multiplyMatrices(a, b) {
	const out = /* @__PURE__ */ new Float32Array(16);
	for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
	return out;
}
// src/geometry/draw.ts
var Vertex = class {
	position;
	normal;
	uv;
	constructor(position, attributes = {}) {
		if (position.length !== 3 || !position.every(Number.isFinite)) throw new TypeError("Vertex position must contain three finite numbers.");
		if (attributes.normal && (attributes.normal.length !== 3 || !attributes.normal.every(Number.isFinite))) throw new TypeError("Vertex normal must contain three finite numbers.");
		if (attributes.uv && (attributes.uv.length !== 2 || !attributes.uv.every(Number.isFinite))) throw new TypeError("Vertex UV must contain two finite numbers.");
		this.position = [
			position[0],
			position[1],
			position[2]
		];
		this.normal = attributes.normal && [
			attributes.normal[0],
			attributes.normal[1],
			attributes.normal[2]
		];
		this.uv = attributes.uv && [attributes.uv[0], attributes.uv[1]];
	}
};
var Triangle = class {
	vertices;
	constructor(a, b, c) {
		if (!(a instanceof Vertex) || !(b instanceof Vertex) || !(c instanceof Vertex)) throw new TypeError("Triangle corners must be created with Aurora.createVertex.");
		if (a === b || b === c || c === a) throw new TypeError("A triangle must use three distinct vertices.");
		this.vertices = [
			a,
			b,
			c
		];
	}
};
var DrawBuilder = class {
	vertices = [];
	vertexIndices = /* @__PURE__ */ new Map();
	indices = [];
	addVertex(vertex) {
		this.register(vertex);
		return this;
	}
	addTriangle(triangleOrA, b, c) {
		const triangle = triangleOrA instanceof Triangle ? triangleOrA : new Triangle(triangleOrA, requireVertex(b), requireVertex(c));
		for (const vertex of triangle.vertices) this.indices.push(this.register(vertex));
		return this;
	}
	addFace(vertices) {
		if (vertices.length < 3) throw new RangeError("A face needs at least three vertices.");
		for (let i = 1; i < vertices.length - 1; i++) this.addTriangle(vertices[0], vertices[i], vertices[i + 1]);
		return this;
	}
	build() {
		if (this.indices.length === 0) throw new Error("Cannot build a draw without triangles or faces.");
		const positions = new Float32Array(this.vertices.length * 3);
		const hasCompleteNormals = this.vertices.every((vertex) => vertex.normal !== void 0);
		const hasCompleteUvs = this.vertices.every((vertex) => vertex.uv !== void 0);
		const normals = hasCompleteNormals ? new Float32Array(this.vertices.length * 3) : void 0;
		const uvs = hasCompleteUvs ? new Float32Array(this.vertices.length * 2) : void 0;
		this.vertices.forEach((vertex, index) => {
			positions.set(vertex.position, index * 3);
			if (normals && vertex.normal) normals.set(vertex.normal, index * 3);
			if (uvs && vertex.uv) uvs.set(vertex.uv, index * 2);
		});
		return validateGeometry({
			positions,
			indices: this.indices,
			normals,
			uvs
		});
	}
	createMesh(material) {
		const mesh = new Mesh(this.build());
		if (material) mesh.material = material;
		return mesh;
	}
	register(vertex) {
		if (!(vertex instanceof Vertex)) throw new TypeError("Draw vertices must be created with Aurora.createVertex.");
		const existing = this.vertexIndices.get(vertex);
		if (existing !== void 0) return existing;
		const index = this.vertices.length;
		this.vertices.push(vertex);
		this.vertexIndices.set(vertex, index);
		return index;
	}
};
function createVertex(positionOrX, yOrAttributes, z, attributes) {
	if (typeof positionOrX === "number") {
		if (typeof yOrAttributes !== "number" || z === void 0) throw new TypeError("createVertex(x, y, z) requires three coordinates.");
		return new Vertex([
			positionOrX,
			yOrAttributes,
			z
		], attributes);
	}
	if (typeof yOrAttributes === "number") throw new TypeError("createVertex(position) expects an optional attributes object.");
	return new Vertex(positionOrX, yOrAttributes);
}
function createTriangle(a, b, c) {
	return new Triangle(a, b, c);
}
function createDraw() {
	return new DrawBuilder();
}
function requireVertex(vertex) {
	if (!vertex) throw new TypeError("createTriangle needs three vertices.");
	return vertex;
}
// src/lighting/directional-light.ts
var DirectionalLight = class {
	direction;
	intensity;
	color;
	constructor(options = {}) {
		this.direction = normalize(options.direction ?? [
			-.55,
			-1,
			-.42
		]);
		this.intensity = options.intensity ?? 3.2;
		this.color = options.color ?? [
			1,
			.91,
			.79
		];
	}
	viewProjection() {
		const view = lookAt([
			-this.direction[0] * 9,
			-this.direction[1] * 9,
			-this.direction[2] * 9
		], [
			0,
			0,
			0
		], [
			0,
			1,
			0
		]);
		return multiply(orthographic(-5, 5, -5, 5, .1, 24), view);
	}
};
function normalize(v) {
	const length = Math.hypot(v[0], v[1], v[2]) || 1;
	return [
		v[0] / length,
		v[1] / length,
		v[2] / length
	];
}
// src/gpu/device.ts
var WebGPUContext = class WebGPUContext {
	device;
	context;
	format;
	constructor(device, context, format) {
		this.device = device;
		this.context = context;
		this.format = format;
	}
	static async create(canvas) {
		if (!("gpu" in navigator)) throw new Error("WebGPU is not available in this browser. Use a current Safari, Chrome, or Edge release on supported hardware.");
		const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" }) ?? await navigator.gpu.requestAdapter();
		if (!adapter) throw new Error("No compatible WebGPU adapter was found on this device.");
		const device = await adapter.requestDevice();
		const context = canvas.getContext("webgpu");
		if (!context) {
			device.destroy();
			throw new Error("The browser could not create a WebGPU canvas context.");
		}
		const format = navigator.gpu.getPreferredCanvasFormat();
		try {
			context.configure({
				device,
				format,
				alphaMode: "opaque"
			});
		} catch (error) {
			device.destroy();
			throw new Error("The browser could not configure the WebGPU canvas context.", { cause: error });
		}
		return new WebGPUContext(device, context, format);
	}
	createBuffer(data, usage) {
		const buffer = this.device.createBuffer({
			size: alignTo(data.byteLength, 4),
			usage,
			mappedAtCreation: true
		});
		new Uint8Array(buffer.getMappedRange()).set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
		buffer.unmap();
		return buffer;
	}
	destroy() {
		this.device.destroy();
	}
};
function alignTo(value, alignment) {
	return Math.ceil(value / alignment) * alignment;
}
// src/shaders/shaders.ts
var shadowShader = `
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
var pbrShader = `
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
var mipmapShader = `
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
// src/renderer/renderer.ts
var MATERIAL_TEXTURE_SLOTS = [
	"baseColorTexture",
	"normalTexture",
	"metallicRoughnessTexture",
	"occlusionTexture",
	"emissiveTexture"
];
var Renderer = class Renderer {
	deviceLost;
	onDeviceLost;
	onGPUError;
	gpu;
	shadowTexture;
	shadowView;
	shadowSampler;
	shadowBindGroupLayout;
	pbrBindGroupLayout;
	shadowPipeline;
	shadowDoubleSidedPipeline;
	pbrPipeline;
	pbrDoubleSidedPipeline;
	transparentPipeline;
	transparentDoubleSidedPipeline;
	mipmapPipeline;
	mipmapSrgbPipeline;
	mipmapSampler;
	meshCache = /* @__PURE__ */ new Map();
	textureCache = /* @__PURE__ */ new Map();
	ownedTextures = /* @__PURE__ */ new Set();
	fallbackBaseColor;
	fallbackNormal;
	fallbackMetallicRoughness;
	fallbackOcclusion;
	fallbackEmissive;
	fallbackEnvironment;
	shaderModules;
	uncapturedErrorHandler = (event) => {
		this.onGPUError?.(event.error.message);
	};
	shadowSize = 2048;
	depthTexture;
	depthView;
	depthWidth = 0;
	depthHeight = 0;
	frameCount = 0;
	fpsStart = performance.now();
	environment;
	environmentIntensity = 1;
	lost = false;
	destroyed = false;
	constructor(canvas, gpu) {
		this.gpu = gpu;
		const device = gpu.device;
		this.deviceLost = device.lost.then((info) => {
			this.lost = true;
			const result = {
				reason: info.reason,
				message: info.message
			};
			this.onDeviceLost?.(result);
			return result;
		});
		this.shadowTexture = device.createTexture({
			size: [
				this.shadowSize,
				this.shadowSize,
				1
			],
			format: "depth32float",
			usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING
		});
		this.shadowView = this.shadowTexture.createView();
		this.shadowSampler = device.createSampler({ compare: "less-equal" });
		this.mipmapSampler = device.createSampler({
			minFilter: "linear",
			magFilter: "linear"
		});
		const shadowModule = device.createShaderModule({ code: shadowShader });
		const pbrModule = device.createShaderModule({ code: pbrShader });
		const mipmapModule = device.createShaderModule({ code: mipmapShader });
		this.shaderModules = [
			shadowModule,
			pbrModule,
			mipmapModule
		];
		this.shadowBindGroupLayout = device.createBindGroupLayout({ entries: [{
			binding: 0,
			visibility: GPUShaderStage.VERTEX,
			buffer: {
				type: "uniform",
				minBindingSize: 368
			}
		}] });
		this.pbrBindGroupLayout = device.createBindGroupLayout({ entries: [
			{
				binding: 0,
				visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
				buffer: {
					type: "uniform",
					minBindingSize: 368
				}
			},
			{
				binding: 1,
				visibility: GPUShaderStage.FRAGMENT,
				texture: {
					sampleType: "depth",
					viewDimension: "2d"
				}
			},
			{
				binding: 2,
				visibility: GPUShaderStage.FRAGMENT,
				sampler: { type: "comparison" }
			},
			...[
				3,
				5,
				7,
				9,
				11,
				13
			].map((binding) => ({
				binding,
				visibility: GPUShaderStage.FRAGMENT,
				texture: {
					sampleType: "float",
					viewDimension: "2d"
				}
			})),
			...[
				4,
				6,
				8,
				10,
				12,
				14
			].map((binding) => ({
				binding,
				visibility: GPUShaderStage.FRAGMENT,
				sampler: { type: "filtering" }
			}))
		] });
		const shadowLayout = device.createPipelineLayout({ bindGroupLayouts: [this.shadowBindGroupLayout] });
		const pbrLayout = device.createPipelineLayout({ bindGroupLayouts: [this.pbrBindGroupLayout] });
		this.shadowPipeline = createShadowPipeline(device, shadowModule, shadowLayout, "back");
		this.shadowDoubleSidedPipeline = createShadowPipeline(device, shadowModule, shadowLayout, "none");
		this.pbrPipeline = createPbrPipeline(device, pbrModule, gpu.format, pbrLayout, "back");
		this.pbrDoubleSidedPipeline = createPbrPipeline(device, pbrModule, gpu.format, pbrLayout, "none");
		this.transparentPipeline = createPbrPipeline(device, pbrModule, gpu.format, pbrLayout, "back", false);
		this.transparentDoubleSidedPipeline = createPbrPipeline(device, pbrModule, gpu.format, pbrLayout, "none", false);
		this.mipmapPipeline = device.createRenderPipeline({
			layout: "auto",
			vertex: {
				module: mipmapModule,
				entryPoint: "vertexMain"
			},
			fragment: {
				module: mipmapModule,
				entryPoint: "fragmentMain",
				targets: [{ format: "rgba8unorm" }]
			},
			primitive: { topology: "triangle-list" }
		});
		this.mipmapSrgbPipeline = device.createRenderPipeline({
			layout: "auto",
			vertex: {
				module: mipmapModule,
				entryPoint: "vertexMain"
			},
			fragment: {
				module: mipmapModule,
				entryPoint: "fragmentMain",
				targets: [{ format: "rgba8unorm-srgb" }]
			},
			primitive: { topology: "triangle-list" }
		});
		this.fallbackBaseColor = this.createPixelTexture([
			255,
			255,
			255,
			255
		], "rgba8unorm-srgb");
		this.fallbackNormal = this.createPixelTexture([
			128,
			128,
			255,
			255
		]);
		this.fallbackMetallicRoughness = this.createPixelTexture([
			255,
			255,
			255,
			255
		]);
		this.fallbackOcclusion = this.createPixelTexture([
			255,
			255,
			255,
			255
		]);
		this.fallbackEmissive = this.createPixelTexture([
			255,
			255,
			255,
			255
		], "rgba8unorm-srgb");
		this.fallbackEnvironment = this.createPixelTexture([
			48,
			57,
			73,
			255
		], "rgba8unorm-srgb");
		this.resize(canvas);
		device.addEventListener("uncapturederror", this.uncapturedErrorHandler);
	}
	static async create(canvas) {
		const gpu = await WebGPUContext.create(canvas);
		gpu.device.pushErrorScope("validation");
		let renderer;
		try {
			renderer = new Renderer(canvas, gpu);
		} catch (error) {
			const validationError = await gpu.device.popErrorScope();
			gpu.destroy();
			if (validationError) throw new Error(`WebGPU renderer initialization failed: ${validationError.message}`, { cause: error });
			throw error;
		}
		const validationError = await gpu.device.popErrorScope();
		let compilationMessages;
		try {
			compilationMessages = (await Promise.all(renderer.shaderModules.map((module) => module.getCompilationInfo()))).flatMap((info, index) => info.messages.filter((message) => message.type === "error").map((message) => `${[
				"shadow",
				"PBR",
				"mipmap"
			][index]} WGSL ${message.lineNum}:${message.linePos}: ${message.message}`));
		} catch (error) {
			renderer.destroy();
			throw new Error("Unable to retrieve WebGPU shader compilation diagnostics.", { cause: error });
		}
		if (validationError || compilationMessages.length > 0) {
			const details = [validationError?.message, ...compilationMessages].filter(Boolean).join("\n");
			renderer.destroy();
			throw new Error(`WebGPU renderer initialization failed:\n${details}`);
		}
		return renderer;
	}
	setEnvironment(texture, intensity = 1) {
		if (!Number.isFinite(intensity) || intensity < 0) throw new RangeError("Environment intensity must be a non-negative finite number.");
		this.environment = texture;
		this.environmentIntensity = intensity;
	}
	get isDeviceLost() {
		return this.lost;
	}
	resize(canvas) {
		const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
		const width = Math.max(1, Math.round(canvas.clientWidth * pixelRatio));
		const height = Math.max(1, Math.round(canvas.clientHeight * pixelRatio));
		if (canvas.width !== width || canvas.height !== height) {
			canvas.width = width;
			canvas.height = height;
			this.gpu.context.configure({
				device: this.gpu.device,
				format: this.gpu.format,
				alphaMode: "opaque"
			});
		}
	}
	render(scene, camera, light) {
		if (this.destroyed || this.lost) return void 0;
		const { device } = this.gpu;
		const canvas = this.gpu.context.canvas;
		this.resize(canvas);
		const draws = scene.getMeshTransforms();
		this.releaseUnusedMeshes(draws);
		this.releaseUnusedTextures(draws);
		const aspect = canvas.width / canvas.height;
		const viewProjection = camera.viewProjection(aspect);
		const lightViewProjection = light.viewProjection();
		const encoder = device.createCommandEncoder();
		const shadowPass = encoder.beginRenderPass({
			colorAttachments: [],
			depthStencilAttachment: {
				view: this.shadowView,
				depthClearValue: 1,
				depthLoadOp: "clear",
				depthStoreOp: "store"
			}
		});
		for (const { mesh, worldMatrix } of draws) {
			const buffers = this.getMeshBuffers(mesh);
			this.writeUniforms(mesh, worldMatrix, buffers, camera.position, light, viewProjection, lightViewProjection);
			shadowPass.setPipeline(mesh.material.doubleSided ? this.shadowDoubleSidedPipeline : this.shadowPipeline);
			shadowPass.setBindGroup(0, buffers.shadowBindGroup);
			shadowPass.setVertexBuffer(0, buffers.position);
			shadowPass.setIndexBuffer(buffers.index, "uint32");
			shadowPass.drawIndexed(buffers.indexCount);
		}
		shadowPass.end();
		const depthView = this.getDepthView(canvas.width, canvas.height);
		const colorView = this.gpu.context.getCurrentTexture().createView();
		const renderPass = encoder.beginRenderPass({
			colorAttachments: [{
				view: colorView,
				clearValue: {
					r: .024,
					g: .033,
					b: .05,
					a: 1
				},
				loadOp: "clear",
				storeOp: "store"
			}],
			depthStencilAttachment: {
				view: depthView,
				depthClearValue: 1,
				depthLoadOp: "clear",
				depthStoreOp: "discard"
			}
		});
		const renderDraws = orderForTransparency(draws, camera.position);
		for (const { mesh, worldMatrix } of renderDraws) {
			const buffers = this.getMeshBuffers(mesh);
			this.writeUniforms(mesh, worldMatrix, buffers, camera.position, light, viewProjection, lightViewProjection);
			const transparent = mesh.material.alphaMode === "blend";
			renderPass.setPipeline(transparent ? mesh.material.doubleSided ? this.transparentDoubleSidedPipeline : this.transparentPipeline : mesh.material.doubleSided ? this.pbrDoubleSidedPipeline : this.pbrPipeline);
			renderPass.setBindGroup(0, this.getPbrBindGroup(mesh.material, buffers));
			renderPass.setVertexBuffer(0, buffers.position);
			renderPass.setVertexBuffer(1, buffers.normal);
			renderPass.setVertexBuffer(2, buffers.uv);
			renderPass.setIndexBuffer(buffers.index, "uint32");
			renderPass.drawIndexed(buffers.indexCount);
		}
		renderPass.end();
		device.queue.submit([encoder.finish()]);
		this.frameCount++;
		const now = performance.now();
		if (now - this.fpsStart >= 1e3) {
			const fps = Math.round(this.frameCount * 1e3 / (now - this.fpsStart));
			this.frameCount = 0;
			this.fpsStart = now;
			return fps;
		}
	}
	destroy() {
		if (this.destroyed) return;
		this.destroyed = true;
		this.gpu.device.removeEventListener("uncapturederror", this.uncapturedErrorHandler);
		for (const buffers of this.meshCache.values()) this.destroyMeshBuffers(buffers);
		this.meshCache.clear();
		this.shadowTexture.destroy();
		this.depthTexture?.destroy();
		for (const texture of this.ownedTextures) texture.destroy();
		this.ownedTextures.clear();
		this.gpu.destroy();
	}
	getMeshBuffers(mesh) {
		const cached = this.meshCache.get(mesh);
		if (cached) {
			if (cached.geometryRevision !== mesh.geometryRevision) this.updateMeshBuffers(mesh, cached);
			return cached;
		}
		const device = this.gpu.device;
		const geometry = mesh.geometry;
		const uniform = device.createBuffer({
			size: 368,
			usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
		});
		const buffers = {
			position: this.gpu.createBuffer(geometry.positions, GPUBufferUsage.VERTEX),
			normal: this.gpu.createBuffer(geometry.normals, GPUBufferUsage.VERTEX),
			uv: this.gpu.createBuffer(geometry.uvs, GPUBufferUsage.VERTEX),
			index: this.gpu.createBuffer(geometry.indices, GPUBufferUsage.INDEX),
			uniform,
			uniformData: /* @__PURE__ */ new Float32Array(92),
			shadowBindGroup: device.createBindGroup({
				layout: this.shadowBindGroupLayout,
				entries: [{
					binding: 0,
					resource: { buffer: uniform }
				}]
			}),
			textureAssets: [],
			environment: void 0,
			geometryRevision: mesh.geometryRevision,
			indexCount: geometry.indices.length
		};
		this.meshCache.set(mesh, buffers);
		return buffers;
	}
	updateMeshBuffers(mesh, buffers) {
		const geometry = mesh.geometry;
		buffers.position = this.updateBuffer(buffers.position, geometry.positions, GPUBufferUsage.VERTEX);
		buffers.normal = this.updateBuffer(buffers.normal, geometry.normals, GPUBufferUsage.VERTEX);
		buffers.uv = this.updateBuffer(buffers.uv, geometry.uvs, GPUBufferUsage.VERTEX);
		buffers.index = this.updateBuffer(buffers.index, geometry.indices, GPUBufferUsage.INDEX);
		buffers.indexCount = geometry.indices.length;
		buffers.geometryRevision = mesh.geometryRevision;
	}
	updateBuffer(buffer, data, usage) {
		const size = Math.max(4, Math.ceil(data.byteLength / 4) * 4);
		if (buffer.size !== size) {
			buffer.destroy();
			return this.gpu.createBuffer(data, usage);
		}
		this.gpu.device.queue.writeBuffer(buffer, 0, data);
		return buffer;
	}
	writeUniforms(mesh, model, buffers, cameraPosition, light, viewProjection, lightViewProjection) {
		const data = buffers.uniformData;
		data.set(model, 0);
		data.set(viewProjection, 16);
		data.set(lightViewProjection, 32);
		data.set(normalMatrix(model), 48);
		data.set([
			cameraPosition[0],
			cameraPosition[1],
			cameraPosition[2],
			1
		], 64);
		data.set([
			light.direction[0],
			light.direction[1],
			light.direction[2],
			light.intensity
		], 68);
		data.set([...mesh.material.color, mesh.material.opacity], 72);
		data.set([...light.color, 1], 76);
		data.set([
			mesh.material.metallic,
			mesh.material.roughness,
			mesh.material.aoStrength,
			mesh.material.normalScale
		], 80);
		data.set([...mesh.material.emissive, mesh.material.alphaCutoff], 84);
		data.set([
			alphaModeValue(mesh.material),
			mesh.material.normalTexture ? 1 : 0,
			this.environmentIntensity,
			mesh.material.doubleSided ? 1 : 0
		], 88);
		this.gpu.device.queue.writeBuffer(buffers.uniform, 0, data);
	}
	getPbrBindGroup(material, buffers) {
		const assets = MATERIAL_TEXTURE_SLOTS.map((slot) => material[slot]);
		if (buffers.pbrBindGroup && buffers.environment === this.environment && assets.every((asset, index) => asset === buffers.textureAssets[index])) return buffers.pbrBindGroup;
		const fallback = [
			this.fallbackBaseColor,
			this.fallbackNormal,
			this.fallbackMetallicRoughness,
			this.fallbackOcclusion,
			this.fallbackEmissive
		];
		const entries = [
			{
				binding: 0,
				resource: { buffer: buffers.uniform }
			},
			{
				binding: 1,
				resource: this.shadowView
			},
			{
				binding: 2,
				resource: this.shadowSampler
			}
		];
		for (let i = 0; i < assets.length; i++) {
			const isColor = i === 0 || i === 4;
			const gpuTexture = assets[i] ? this.getTexture(assets[i], isColor) : fallback[i];
			entries.push({
				binding: 3 + i * 2,
				resource: gpuTexture.view
			});
			entries.push({
				binding: 4 + i * 2,
				resource: gpuTexture.sampler
			});
		}
		const environment = this.environment ? this.getTexture(this.environment, true) : this.fallbackEnvironment;
		entries.push({
			binding: 13,
			resource: environment.view
		});
		entries.push({
			binding: 14,
			resource: environment.sampler
		});
		buffers.textureAssets = assets;
		buffers.environment = this.environment;
		buffers.pbrBindGroup = this.gpu.device.createBindGroup({
			layout: this.pbrBindGroupLayout,
			entries
		});
		return buffers.pbrBindGroup;
	}
	getTexture(asset, srgb) {
		const format = srgb ? "rgba8unorm-srgb" : "rgba8unorm";
		let entries = this.textureCache.get(asset);
		if (!entries) {
			entries = {};
			this.textureCache.set(asset, entries);
		}
		const cached = entries[format];
		if (cached) return cached;
		const device = this.gpu.device;
		const { image } = asset;
		if (image.width > device.limits.maxTextureDimension2D || image.height > device.limits.maxTextureDimension2D) throw new RangeError(`Texture dimensions ${image.width}x${image.height} exceed the device limit of ${device.limits.maxTextureDimension2D}.`);
		const mipLevelCount = Math.floor(Math.log2(Math.max(image.width, image.height))) + 1;
		const texture = device.createTexture({
			size: [
				image.width,
				image.height,
				1
			],
			mipLevelCount,
			format,
			usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
		});
		device.queue.copyExternalImageToTexture({ source: image }, {
			texture,
			mipLevel: 0
		}, [image.width, image.height]);
		if (mipLevelCount > 1) this.generateMipmaps(texture, mipLevelCount, srgb);
		const sampler = device.createSampler({
			addressModeU: asset.sampler.wrapS,
			addressModeV: asset.sampler.wrapT,
			magFilter: asset.sampler.magFilter,
			minFilter: asset.sampler.minFilter,
			mipmapFilter: asset.sampler.mipmapFilter
		});
		const gpuTexture = {
			texture,
			view: texture.createView(),
			sampler
		};
		entries[format] = gpuTexture;
		this.ownedTextures.add(texture);
		return gpuTexture;
	}
	releaseUnusedTextures(draws) {
		const active = /* @__PURE__ */ new Set();
		for (const { mesh } of draws) for (const slot of MATERIAL_TEXTURE_SLOTS) {
			const texture = mesh.material[slot];
			if (texture) active.add(texture);
		}
		if (this.environment) active.add(this.environment);
		for (const [asset, variants] of this.textureCache) {
			if (active.has(asset)) continue;
			for (const gpuTexture of Object.values(variants)) {
				if (!gpuTexture) continue;
				gpuTexture.texture.destroy();
				this.ownedTextures.delete(gpuTexture.texture);
			}
			this.textureCache.delete(asset);
		}
	}
	generateMipmaps(texture, levels, srgb) {
		const device = this.gpu.device;
		const pipeline = srgb ? this.mipmapSrgbPipeline : this.mipmapPipeline;
		const encoder = device.createCommandEncoder();
		for (let level = 1; level < levels; level++) {
			const source = texture.createView({
				baseMipLevel: level - 1,
				mipLevelCount: 1
			});
			const target = texture.createView({
				baseMipLevel: level,
				mipLevelCount: 1
			});
			const bindGroup = device.createBindGroup({
				layout: pipeline.getBindGroupLayout(0),
				entries: [{
					binding: 0,
					resource: source
				}, {
					binding: 1,
					resource: this.mipmapSampler
				}]
			});
			const pass = encoder.beginRenderPass({ colorAttachments: [{
				view: target,
				loadOp: "clear",
				storeOp: "store"
			}] });
			pass.setPipeline(pipeline);
			pass.setBindGroup(0, bindGroup);
			pass.draw(3);
			pass.end();
		}
		device.queue.submit([encoder.finish()]);
	}
	createPixelTexture(pixel, format = "rgba8unorm") {
		const texture = this.gpu.device.createTexture({
			size: [
				1,
				1,
				1
			],
			format,
			usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST
		});
		this.gpu.device.queue.writeTexture({ texture }, new Uint8Array(pixel), { bytesPerRow: 4 }, [
			1,
			1,
			1
		]);
		const result = {
			texture,
			view: texture.createView(),
			sampler: this.gpu.device.createSampler({
				minFilter: "linear",
				magFilter: "linear"
			})
		};
		this.ownedTextures.add(texture);
		return result;
	}
	releaseUnusedMeshes(draws) {
		const active = new Set(draws.map(({ mesh }) => mesh));
		for (const [mesh, buffers] of this.meshCache) if (!active.has(mesh)) {
			this.destroyMeshBuffers(buffers);
			this.meshCache.delete(mesh);
		}
	}
	destroyMeshBuffers(buffers) {
		buffers.position.destroy();
		buffers.normal.destroy();
		buffers.uv.destroy();
		buffers.index.destroy();
		buffers.uniform.destroy();
	}
	getDepthView(width, height) {
		if (!this.depthTexture || width !== this.depthWidth || height !== this.depthHeight) {
			this.depthTexture?.destroy();
			this.depthWidth = width;
			this.depthHeight = height;
			this.depthTexture = this.gpu.device.createTexture({
				size: [
					width,
					height,
					1
				],
				format: "depth24plus",
				usage: GPUTextureUsage.RENDER_ATTACHMENT
			});
			this.depthView = this.depthTexture.createView();
		}
		return this.depthView;
	}
};
function alphaModeValue(material) {
	return material.alphaMode === "mask" ? 1 : material.alphaMode === "blend" ? 2 : 0;
}
function createShadowPipeline(device, module, layout, cullMode) {
	return device.createRenderPipeline({
		layout,
		vertex: {
			module,
			entryPoint: "vertexMain",
			buffers: [{
				arrayStride: 12,
				attributes: [{
					shaderLocation: 0,
					offset: 0,
					format: "float32x3"
				}]
			}]
		},
		primitive: {
			topology: "triangle-list",
			cullMode
		},
		depthStencil: {
			format: "depth32float",
			depthWriteEnabled: true,
			depthCompare: "less"
		}
	});
}
function createPbrPipeline(device, module, format, layout, cullMode, depthWriteEnabled = true) {
	return device.createRenderPipeline({
		layout,
		vertex: {
			module,
			entryPoint: "vertexMain",
			buffers: [
				{
					arrayStride: 12,
					attributes: [{
						shaderLocation: 0,
						offset: 0,
						format: "float32x3"
					}]
				},
				{
					arrayStride: 12,
					attributes: [{
						shaderLocation: 1,
						offset: 0,
						format: "float32x3"
					}]
				},
				{
					arrayStride: 8,
					attributes: [{
						shaderLocation: 2,
						offset: 0,
						format: "float32x2"
					}]
				}
			]
		},
		fragment: {
			module,
			entryPoint: "fragmentMain",
			targets: [{
				format,
				blend: {
					color: {
						srcFactor: "src-alpha",
						dstFactor: "one-minus-src-alpha",
						operation: "add"
					},
					alpha: {
						srcFactor: "one",
						dstFactor: "one-minus-src-alpha",
						operation: "add"
					}
				}
			}]
		},
		primitive: {
			topology: "triangle-list",
			cullMode
		},
		depthStencil: {
			format: "depth24plus",
			depthWriteEnabled,
			depthCompare: "less"
		}
	});
}
function orderForTransparency(draws, cameraPosition) {
	const opaque = [];
	const transparent = [];
	for (const draw of draws) (draw.mesh.material.alphaMode === "blend" ? transparent : opaque).push(draw);
	transparent.sort((a, b) => distanceSquared(b.worldMatrix, cameraPosition) - distanceSquared(a.worldMatrix, cameraPosition));
	return opaque.concat(transparent);
}
function distanceSquared(matrix, point) {
	const x = matrix[12] - point[0];
	const y = matrix[13] - point[1];
	const z = matrix[14] - point[2];
	return x * x + y * y + z * z;
}
// src/textures/texture.ts
var TextureAsset = class TextureAsset {
	image;
	sampler;
	constructor(image, sampler = {}) {
		if (image.width === 0 || image.height === 0) throw new RangeError("Texture image dimensions must be non-zero.");
		if (![
			void 0,
			"nearest",
			"linear"
		].includes(sampler.magFilter) || ![
			void 0,
			"nearest",
			"linear"
		].includes(sampler.minFilter) || ![
			void 0,
			"nearest",
			"linear"
		].includes(sampler.mipmapFilter) || ![
			void 0,
			"clamp-to-edge",
			"repeat",
			"mirror-repeat"
		].includes(sampler.wrapS) || ![
			void 0,
			"clamp-to-edge",
			"repeat",
			"mirror-repeat"
		].includes(sampler.wrapT)) throw new TypeError("Texture sampler contains an unsupported filter or address mode.");
		this.image = image;
		this.sampler = {
			magFilter: sampler.magFilter ?? "linear",
			minFilter: sampler.minFilter ?? "linear",
			mipmapFilter: sampler.mipmapFilter ?? "linear",
			wrapS: sampler.wrapS ?? "repeat",
			wrapT: sampler.wrapT ?? "repeat"
		};
	}
	static async load(url, sampler = {}, signal) {
		const response = await fetch(url, { signal });
		if (!response.ok) throw new Error(`Failed to load texture "${url}": ${response.status} ${response.statusText}`);
		const blob = await response.blob();
		try {
			return new TextureAsset(await createImageBitmap(blob), sampler);
		} catch (error) {
			throw new Error(`Failed to decode texture "${url}".`, { cause: error });
		}
	}
	dispose() {
		this.image.close();
	}
};
// src/models/gltf.ts
var COMPONENTS = {
	SCALAR: 1,
	VEC2: 2,
	VEC3: 3,
	VEC4: 4
};
var COMPONENT_BYTES = {
	5120: 1,
	5121: 1,
	5122: 2,
	5123: 2,
	5125: 4,
	5126: 4
};
async function loadGLTF(source, options = {}) {
	const { json, binaryChunk, baseUrl } = await readDocument(source, options);
	if (json.asset?.version !== "2.0") throw new Error(`Unsupported glTF version "${json.asset?.version ?? "missing"}"; AURORA supports glTF 2.0.`);
	const supportedExtensions = /* @__PURE__ */ new Set();
	const unsupported = (json.extensionsRequired ?? []).filter((extension) => !supportedExtensions.has(extension));
	if (unsupported.length > 0) throw new Error(`Unsupported required glTF extension(s): ${unsupported.join(", ")}`);
	const buffers = await readBuffers(json, binaryChunk, baseUrl, options.signal);
	const textures = createTextures(json, await readImages(json, buffers, baseUrl, options.signal));
	const materials = (json.materials ?? []).map((material) => makeMaterial(material, textures));
	const defaultMaterial = new Material({
		baseColor: [
			1,
			1,
			1,
			1
		],
		metallic: 1,
		roughness: 1
	});
	const meshes = (json.meshes ?? []).map((mesh, meshIndex) => mesh.primitives.map((primitive, primitiveIndex) => {
		if ((primitive.mode ?? 4) !== 4) throw new Error(`glTF mesh ${meshIndex} primitive ${primitiveIndex} is not TRIANGLES; other primitive modes are not supported.`);
		if (primitive.attributes.POSITION === void 0) throw new Error(`glTF mesh ${meshIndex} primitive ${primitiveIndex} has no POSITION attribute.`);
		const positions = readAccessor(json, buffers, primitive.attributes.POSITION);
		if (positions.components !== 3) throw new Error(`glTF mesh ${meshIndex} POSITION accessor must be VEC3.`);
		const normalAccessor = primitive.attributes.NORMAL === void 0 ? void 0 : readAccessor(json, buffers, primitive.attributes.NORMAL);
		const uvAccessor = primitive.attributes.TEXCOORD_0 === void 0 ? void 0 : readAccessor(json, buffers, primitive.attributes.TEXCOORD_0);
		if (normalAccessor && normalAccessor.components !== 3) throw new Error("glTF NORMAL accessor must be VEC3.");
		if (uvAccessor && uvAccessor.components !== 2) throw new Error("glTF TEXCOORD_0 accessor must be VEC2.");
		let indices;
		if (primitive.indices === void 0) indices = Array.from({ length: positions.values.length / 3 }, (_, index) => index);
		else {
			const indexAccessor = json.accessors?.[primitive.indices];
			if (!indexAccessor || indexAccessor.type !== "SCALAR" || ![
				5121,
				5123,
				5125
			].includes(indexAccessor.componentType) || indexAccessor.normalized) throw new TypeError(`glTF mesh ${meshIndex} primitive ${primitiveIndex} has an invalid index accessor.`);
			indices = readAccessor(json, buffers, primitive.indices).values;
		}
		const result = new Mesh(createCustomGeometry({
			positions: positions.values,
			indices,
			normals: normalAccessor?.values,
			uvs: uvAccessor?.values
		}));
		result.name = `${mesh.name ?? `Mesh ${meshIndex}`} / Primitive ${primitiveIndex}`;
		if (primitive.material !== void 0) {
			const material = materials[primitive.material];
			if (!material) throw new RangeError(`glTF primitive references missing material ${primitive.material}.`);
			result.material = material;
		} else result.material = defaultMaterial;
		return result;
	}));
	const scene = new Scene();
	const sourceNodes = json.nodes ?? [];
	const nodes = sourceNodes.map((sourceNode, index) => {
		const node = new SceneNode();
		node.name = sourceNode.name ?? `Node ${index}`;
		if (sourceNode.matrix) {
			if (sourceNode.matrix.length !== 16 || sourceNode.matrix.some((value) => !Number.isFinite(value))) throw new TypeError(`glTF node ${index} has an invalid matrix.`);
			node.transform.set(sourceNode.matrix);
		} else node.transform.set(composeTransform(sourceNode.translation ?? [
			0,
			0,
			0
		], sourceNode.rotation ?? [
			0,
			0,
			0,
			1
		], sourceNode.scale ?? [
			1,
			1,
			1
		]));
		if (sourceNode.mesh !== void 0) {
			const meshPrimitives = meshes[sourceNode.mesh];
			if (!meshPrimitives) throw new RangeError(`glTF node ${index} references missing mesh ${sourceNode.mesh}.`);
			for (const mesh of meshPrimitives) node.add(mesh);
		}
		return node;
	});
	sourceNodes.forEach((sourceNode, index) => {
		for (const childIndex of sourceNode.children ?? []) {
			const child = nodes[childIndex];
			if (!child) throw new RangeError(`glTF node ${index} references missing child node ${childIndex}.`);
			nodes[index].add(child);
		}
	});
	const sceneIndex = json.scene ?? 0;
	const roots = json.scenes?.[sceneIndex]?.nodes ?? nodes.map((_, index) => index).filter((index) => !sourceNodes.some((node) => node.children?.includes(index)));
	for (const index of roots) {
		const root = nodes[index];
		if (!root) throw new RangeError(`glTF scene references missing root node ${index}.`);
		scene.add(root);
	}
	if (!json.nodes?.length && meshes.length > 0) for (const primitives of meshes) for (const mesh of primitives) scene.add(mesh);
	return scene;
}
async function readDocument(source, options) {
	let bytes;
	let baseUrl = options.baseUrl;
	if (typeof source === "string") {
		const url = new URL(source, typeof location === "undefined" ? void 0 : location.href);
		const response = await fetch(url, { signal: options.signal });
		if (!response.ok) throw new Error(`Failed to load model "${url}": ${response.status} ${response.statusText}`);
		bytes = await response.arrayBuffer();
		baseUrl ??= new URL(".", url).href;
	} else bytes = source;
	const view = new DataView(bytes);
	if (bytes.byteLength >= 12 && view.getUint32(0, true) === 0x46546c67) {
		if (view.getUint32(4, true) !== 2 || view.getUint32(8, true) !== bytes.byteLength) throw new TypeError("Invalid GLB header or unsupported GLB version.");
		let offset = 12;
		let json;
		let binaryChunk;
		while (offset + 8 <= bytes.byteLength) {
			const length = view.getUint32(offset, true);
			const type = view.getUint32(offset + 4, true);
			const start = offset + 8;
			const end = start + length;
			if (end > bytes.byteLength) throw new RangeError("GLB chunk extends beyond the file length.");
			if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(bytes.slice(start, end)).replace(/\0+$/g, ""));
			else if (type === 5130562 && !binaryChunk) binaryChunk = bytes.slice(start, end);
			offset = end;
		}
		if (!json) throw new TypeError("GLB file does not contain a JSON chunk.");
		return {
			json,
			binaryChunk,
			baseUrl
		};
	}
	return {
		json: JSON.parse(new TextDecoder().decode(bytes)),
		baseUrl
	};
}
async function readBuffers(json, binaryChunk, baseUrl, signal) {
	const results = [];
	for (let index = 0; index < (json.buffers ?? []).length; index++) {
		const buffer = json.buffers[index];
		let data;
		if (!buffer.uri && index === 0 && binaryChunk) data = binaryChunk;
		else if (buffer.uri?.startsWith("data:")) data = decodeDataUri(buffer.uri);
		else if (buffer.uri && baseUrl) {
			const url = new URL(buffer.uri, baseUrl);
			const response = await fetch(url, { signal });
			if (!response.ok) throw new Error(`Failed to load glTF buffer "${url}": ${response.status} ${response.statusText}`);
			data = await response.arrayBuffer();
		} else throw new Error(`glTF buffer ${index} has no resolvable URI or GLB binary chunk.`);
		if (data.byteLength < buffer.byteLength) throw new RangeError(`glTF buffer ${index} is shorter than its declared byteLength.`);
		results.push(data);
	}
	return results;
}
async function readImages(json, buffers, baseUrl, signal) {
	const images = [];
	for (let index = 0; index < (json.images ?? []).length; index++) {
		const image = json.images[index];
		let blob;
		if (image.uri?.startsWith("data:")) {
			const data = decodeDataUri(image.uri);
			blob = new Blob([data], { type: image.uri.slice(5, image.uri.indexOf(";")) || image.mimeType });
		} else if (image.uri && baseUrl) {
			const response = await fetch(new URL(image.uri, baseUrl), { signal });
			if (!response.ok) throw new Error(`Failed to load glTF image ${index}: ${response.status} ${response.statusText}`);
			blob = await response.blob();
		} else if (image.bufferView !== void 0) {
			const view = json.bufferViews?.[image.bufferView];
			if (!view) throw new RangeError(`glTF image ${index} references missing bufferView ${image.bufferView}.`);
			const source = buffers[view.buffer];
			if (!source) throw new RangeError(`glTF image ${index} references missing buffer ${view.buffer}.`);
			const start = view.byteOffset ?? 0;
			blob = new Blob([source.slice(start, start + view.byteLength)], { type: image.mimeType ?? "application/octet-stream" });
		} else throw new Error(`glTF image ${index} has neither a URI nor a bufferView.`);
		try {
			images.push(await createImageBitmap(blob));
		} catch (error) {
			throw new Error(`Failed to decode glTF image ${index}.`, { cause: error });
		}
	}
	return images;
}
function createTextures(json, images) {
	return (json.textures ?? []).map((texture, index) => {
		if (texture.source === void 0 || !images[texture.source]) throw new RangeError(`glTF texture ${index} references a missing image source.`);
		const sampler = json.samplers?.[texture.sampler ?? -1];
		return new TextureAsset(images[texture.source], samplerOptions(sampler));
	});
}
function makeMaterial(source, textures) {
	const pbr = source.pbrMetallicRoughness ?? {};
	const baseColor = pbr.baseColorFactor ?? [
		1,
		1,
		1,
		1
	];
	const emissive = source.emissiveFactor ?? [
		0,
		0,
		0
	];
	const options = {
		baseColor: [
			baseColor[0],
			baseColor[1],
			baseColor[2],
			baseColor[3]
		],
		metallic: pbr.metallicFactor ?? 1,
		roughness: pbr.roughnessFactor ?? 1,
		emissive: [
			emissive[0],
			emissive[1],
			emissive[2]
		],
		alphaMode: source.alphaMode?.toLowerCase() ?? "opaque",
		alphaCutoff: source.alphaCutoff ?? .5,
		doubleSided: source.doubleSided ?? false
	};
	if (pbr.baseColorTexture) options.baseColorTexture = getTexture(textures, pbr.baseColorTexture);
	if (pbr.metallicRoughnessTexture) options.metallicRoughnessTexture = getTexture(textures, pbr.metallicRoughnessTexture);
	if (source.normalTexture) {
		options.normalTexture = getTexture(textures, source.normalTexture);
		options.normalScale = source.normalTexture.scale ?? 1;
	}
	if (source.occlusionTexture) {
		options.occlusionTexture = getTexture(textures, source.occlusionTexture);
		options.aoStrength = source.occlusionTexture.strength ?? 1;
	}
	if (source.emissiveTexture) options.emissiveTexture = getTexture(textures, source.emissiveTexture);
	const material = new Material(options);
	material.name = source.name ?? "";
	return material;
}
function getTexture(textures, info) {
	if ((info.texCoord ?? 0) !== 0) throw new Error(`AURORA glTF import supports TEXCOORD_0; texCoord ${info.texCoord} is not supported.`);
	const texture = textures[info.index];
	if (!texture) throw new RangeError(`glTF material references missing texture ${info.index}.`);
	return texture;
}
function samplerOptions(sampler) {
	const min = sampler?.minFilter ?? 9987;
	const mipFilter = min === 9984 || min === 9986 ? "nearest" : "linear";
	return {
		magFilter: sampler?.magFilter === 9728 ? "nearest" : "linear",
		minFilter: min === 9728 || min === 9984 || min === 9986 ? "nearest" : "linear",
		mipmapFilter: mipFilter,
		wrapS: addressMode(sampler?.wrapS),
		wrapT: addressMode(sampler?.wrapT)
	};
}
function addressMode(value) {
	if (value === 33071) return "clamp-to-edge";
	if (value === 33648) return "mirror-repeat";
	return "repeat";
}
function readAccessor(json, buffers, accessorIndex) {
	const accessor = json.accessors?.[accessorIndex];
	if (!accessor) throw new RangeError(`glTF references missing accessor ${accessorIndex}.`);
	const components = COMPONENTS[accessor.type];
	const componentBytes = COMPONENT_BYTES[accessor.componentType];
	if (!components || !componentBytes) throw new Error(`glTF accessor ${accessorIndex} uses unsupported type ${accessor.type}/${accessor.componentType}.`);
	if (!Number.isInteger(accessor.count) || accessor.count < 1) throw new RangeError(`glTF accessor ${accessorIndex} has an invalid count.`);
	if (accessor.count * components > 12e6) throw new RangeError(`glTF accessor ${accessorIndex} exceeds AURORA's import size limit.`);
	const result = accessor.type === "SCALAR" && accessor.componentType !== 5126 ? new Uint32Array(accessor.count) : new Float32Array(accessor.count * components);
	if (accessor.bufferView !== void 0) {
		const view = json.bufferViews?.[accessor.bufferView];
		if (!view) throw new RangeError(`glTF accessor ${accessorIndex} references missing bufferView ${accessor.bufferView}.`);
		const buffer = buffers[view.buffer];
		if (!buffer) throw new RangeError(`glTF bufferView ${accessor.bufferView} references missing buffer ${view.buffer}.`);
		const stride = view.byteStride ?? components * componentBytes;
		if (stride < components * componentBytes || stride % componentBytes !== 0) throw new RangeError(`glTF accessor ${accessorIndex} has an invalid byteStride.`);
		const baseOffset = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
		const finalByte = baseOffset + (accessor.count - 1) * stride + components * componentBytes;
		if (baseOffset < (view.byteOffset ?? 0) || finalByte > (view.byteOffset ?? 0) + view.byteLength || finalByte > buffer.byteLength) throw new RangeError(`glTF accessor ${accessorIndex} reads beyond its bufferView.`);
		const data = new DataView(buffer);
		for (let item = 0; item < accessor.count; item++) for (let component = 0; component < components; component++) {
			const raw = readComponent(data, baseOffset + item * stride + component * componentBytes, accessor.componentType);
			const value = accessor.normalized ? normalizeComponent(raw, accessor.componentType) : raw;
			result[item * components + component] = value;
		}
	}
	if (accessor.sparse) applySparse(result, components, accessor, json, buffers);
	return {
		values: result,
		components
	};
}
function applySparse(result, components, accessor, json, buffers) {
	const sparse = accessor.sparse;
	if (sparse.count > accessor.count) throw new RangeError("Sparse accessor count exceeds its base accessor count.");
	const indicesView = json.bufferViews?.[sparse.indices.bufferView];
	const valuesView = json.bufferViews?.[sparse.values.bufferView];
	if (!indicesView || !valuesView) throw new RangeError("Sparse accessor references a missing bufferView.");
	const indexBuffer = buffers[indicesView.buffer];
	const valueBuffer = buffers[valuesView.buffer];
	if (!indexBuffer || !valueBuffer) throw new RangeError("Sparse accessor references a missing buffer.");
	const indexBytes = COMPONENT_BYTES[sparse.indices.componentType];
	if (![
		1,
		2,
		4
	].includes(indexBytes)) throw new TypeError("Sparse accessor indices must use unsigned integer components.");
	const indexData = new DataView(indexBuffer);
	const valueData = new DataView(valueBuffer);
	const indicesOffset = (indicesView.byteOffset ?? 0) + (sparse.indices.byteOffset ?? 0);
	const valuesOffset = (valuesView.byteOffset ?? 0) + (sparse.values.byteOffset ?? 0);
	const itemBytes = COMPONENT_BYTES[accessor.componentType];
	if (![
		5121,
		5123,
		5125
	].includes(sparse.indices.componentType)) throw new TypeError("Sparse accessor indices must use unsigned byte, short, or integer components.");
	if (indicesOffset + sparse.count * indexBytes > (indicesView.byteOffset ?? 0) + indicesView.byteLength || valuesOffset + sparse.count * components * itemBytes > (valuesView.byteOffset ?? 0) + valuesView.byteLength) throw new RangeError("Sparse accessor data extends beyond its bufferView.");
	for (let i = 0; i < sparse.count; i++) {
		const target = readComponent(indexData, indicesOffset + i * indexBytes, sparse.indices.componentType);
		if (target >= accessor.count) throw new RangeError("Sparse accessor index is outside the accessor count.");
		for (let component = 0; component < components; component++) {
			const raw = readComponent(valueData, valuesOffset + (i * components + component) * itemBytes, accessor.componentType);
			const value = accessor.normalized ? normalizeComponent(raw, accessor.componentType) : raw;
			result[target * components + component] = value;
		}
	}
}
function readComponent(view, offset, type) {
	switch (type) {
		case 5120: return view.getInt8(offset);
		case 5121: return view.getUint8(offset);
		case 5122: return view.getInt16(offset, true);
		case 5123: return view.getUint16(offset, true);
		case 5125: return view.getUint32(offset, true);
		case 5126: return view.getFloat32(offset, true);
		default: throw new TypeError(`Unsupported glTF componentType ${type}.`);
	}
}
function normalizeComponent(value, type) {
	if (type === 5120) return Math.max(value / 127, -1);
	if (type === 5121) return value / 255;
	if (type === 5122) return Math.max(value / 32767, -1);
	if (type === 5123) return value / 65535;
	return value;
}
function decodeDataUri(uri) {
	const comma = uri.indexOf(",");
	if (comma < 0) throw new TypeError("Malformed glTF data URI.");
	const header = uri.slice(0, comma);
	const payload = uri.slice(comma + 1);
	if (header.endsWith(";base64")) {
		const decoded = atob(payload);
		const bytes = new Uint8Array(decoded.length);
		for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i);
		return bytes.buffer;
	}
	return new TextEncoder().encode(decodeURIComponent(payload)).buffer;
}
// src/api/index.ts
var Aurora = {
	createScene: () => new Scene(),
	createCamera: (options) => new Camera(options),
	createDirectionalLight: (options) => new DirectionalLight(options),
	createMaterial: (options) => new Material(options),
	generateGeometry: (kind, options) => {
		switch (kind) {
			case "box": return createBox(options);
			case "sphere": return createSphere(options);
			case "cylinder": return createCylinder(options);
			case "cone": return createCone(options);
			case "torus": return createTorus(options);
			case "plane": return createPlane(options?.width ?? options?.depth ?? 20);
			case "torusKnot": return createTorusKnot(options);
		}
	},
	createCustomGeometry,
	createParametricSurface,
	createDraw,
	createTriangle,
	createVertex,
	createMesh: (geometry) => new Mesh(geometry),
	updateGeometry: (mesh, geometry) => mesh.updateGeometry(geometry),
	createTexture: (url, options, signal) => TextureAsset.load(url, options, signal),
	loadGLTF,
	createRenderer: (canvas) => Renderer.create(canvas),
	render: (renderer, scene, camera, light) => renderer.render(scene, camera, light),
	setEnvironment: (renderer, texture, intensity) => renderer.setEnvironment(texture, intensity)
};
export { Aurora, Camera, DirectionalLight, DrawBuilder, Material, Mesh, Renderer, Scene, SceneNode, TextureAsset, Triangle, Vertex };
