// Run in an isolated, local WebGL2 document. Render each corner in atlas space,
// keeping the game's position and pigment attributes in the original bind pose.
(data, source, key) => {
  const size = 2048;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const gl = canvas.getContext("webgl2", { antialias:false, premultipliedAlpha:false, preserveDrawingBuffer:true });
  if (!gl) throw Error("WebGL2 unavailable");
  const program = gl.createProgram();
  function attach(type, text) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, "#version 300 es\nprecision highp float;\n" + text);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  attach(gl.VERTEX_SHADER, `
    in vec2 atlas; in vec3 position; in vec4 paint;
    out vec3 vPoint, vNormal; out vec4 vPaint; out float vAccess;
    void main(){
      vPoint = position; vPaint = paint; vAccess = 1.;
      vNormal = normalize(vec3(-.09, .21, .97));
      gl_Position = vec4(2. * atlas - 1., 0., 1.);
    }`);
  // Neutral light and no baked contact shade. Store four times linear white in RGB;
  // the extra mask separates the emissive opening from the surrounding porcelain.
  let fragment = source.replaceAll("varying ", "in ")
    .replace("void main() {", "out vec4 result; uniform float mask; uniform float gaze; void main() { float innerShell = 0.;")
    .replace("color = mix(color, night, smoothstep(", "innerShell = smoothstep(-.001-aa,.001+aa,rim); color = mix(color, night, smoothstep(")
    .replace("gl_FragColor = vec4(color, 1.);", "result = vec4(mask > .5 ? vec3(innerShell) : sqrt(max(vec3(0.), color * .25)), 1.);")
    .replace("eye + vec2(.087, .025)", "eye + vec2(.087, .025 + .217 * gaze)")
    .replace("#include <colorspace_fragment>", "");
  if (!fragment.includes(".217 * gaze") || !fragment.includes("innerShell = smoothstep")) throw Error("Check the player atlas against turn-rig.ts");
  if (key === "demi") {
    // A second, wider layer follows the same parting at the distance of the bridge.
    const lay = "float lay = mix(locks(front), locks(side), blend);";
    if (!fragment.includes(lay)) throw Error("Check the coat against turn-rig.ts");
    fragment = fragment.replace(lay, lay + `
      float broad = mix(locks(front * .29), locks(side * .29), blend);
      float ear = step(.05, region) * (1. - step(.15, region));
      float lift = max(ear, smoothstep(.23, .28, region));
      lay = clamp(1.18 * lay + (.82 + .61 * lift) * broad, -.40, .39);
      shade *= 1. - ear * .18 * (1. - smoothstep(-.095, -.018, q.y));
    `);
  }
  attach(gl.FRAGMENT_SHADER, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  function attribute(name, values, n) {
    const slot = gl.getAttribLocation(program,name);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(values),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot,n,gl.FLOAT,false,0,0);
  }
  const expand = (values, count) => data.index.flatMap(i => values.slice(i * count, (i + 1) * count));
  attribute("position",expand(data.position,3),3);
  attribute("paint",expand(data.pigment,4),4);
  attribute("atlas",data.uv,2);
  const uniform = name => gl.getUniformLocation(program,name);
  gl.uniform3f(uniform("uTint"),1,1,1);
  gl.uniform3f(uniform("uBounce"),1,1,1);
  gl.disable(gl.DITHER);
  const target = document.createElement("canvas");
  target.width = target.height = size;
  const c = target.getContext("2d",{willReadFrequently:true});
  const files = {};
  function capture(name, blink=0, smile=0, mask=0, gaze=0) {
    gl.uniform1f(uniform("uBlink"),blink);
    gl.uniform1f(uniform("uStoryLight"),smile);
    gl.uniform1f(uniform("mask"),mask);
    gl.uniform1f(uniform("gaze"),gaze);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES,0,data.index.length);
    if (gl.getError() || gl.isContextLost()) throw Error("Failed atlas "+name);
    c.clearRect(0,0,size,size);
    c.drawImage(canvas,0,0);
    const frame = c.getImageData(0,0,size,size);
    // Edge padding for mip filtering when a moving character recedes.
    const pixels = new Uint32Array(frame.data.buffer), fringe = [];
    let filled = 0;
    for (let i = 0; i < pixels.length; i++) {
      if (pixels[i]) filled++;
      else if (pixels[i-1] || pixels[i+1] || pixels[i-size] || pixels[i+size]) fringe.push(i);
    }
    if (filled < pixels.length * .18) throw Error("Sparse texture " + filled);
    let edge = 0;
    for (let ring = 0; ring < 8; ring++) {
      const end = fringe.length;
      for (; edge < end; edge++) {
        const i = fringe[edge];
        if (pixels[i]) continue;
        pixels[i] = pixels[i-1] || pixels[i+1] || pixels[i-size] || pixels[i+size];
        for (const j of [i-1,i+1,i-size,i+size]) if (j>=0 && j<pixels.length && !pixels[j]) fringe.push(j);
      }
    }
    c.putImageData(frame,0,0);
    files[name] = target.toDataURL("image/png");
  }
  capture("rest");
  if (key === "player") {
    capture("mask",0,0,1);
    capture("sleep",1);
    capture("drowsy",.76);
    capture("opening",.43);
    capture("smile",0,1);
    capture("gaze",0,0,0,1);
    capture("fond",0,1,0,1);
  } else {
    capture("blink",1);
  }
  return files;
}
