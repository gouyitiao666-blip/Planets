export interface PlanetDef {
  name: string
  /** radius in world units (three.js scene) */
  radius: number
  /** z-depth offset for the stereoscopic arc (nearer = larger z) */
  z: number
  /** 0 rocky, 1 venus swirl, 2 earth (textured), 3 gas, 4 gas+rings, 5 ice */
  type: number
  /** [bandFreq, turbulence, rotSpeed, storm] */
  misc: [number, number, number, number]
  colorA: [number, number, number]
  colorB: [number, number, number]
  colorC: [number, number, number]
  /** rgb + strength of the atmosphere rim */
  atmo: [number, number, number, number]
  /** degrees of axial tilt */
  tilt: number
  epithet: string
  blurb: string
  /** [label, value] pairs shown as stat chips */
  stats: [string, string][]
}

// laid out left→right along x, arced in z for depth; sun sits far left at x≈-13
export const PLANETS: PlanetDef[] = [
  {
    name: 'Mercury',
    radius: 0.34,
    z: 1.6,
    type: 0,
    misc: [0, 0, 0.05, 0],
    colorA: [0.55, 0.52, 0.48],
    colorB: [0.3, 0.28, 0.26],
    colorC: [0.75, 0.72, 0.68],
    atmo: [0, 0, 0, 0],
    tilt: 0.03,
    epithet: 'The Swift Messenger',
    blurb:
      'Sun-scorched and crater-scarred, racing around the Sun in just 88 days — the smallest and fastest of the eight.',
    stats: [
      ['Distance', '57.9M km'],
      ['Day', '59 days'],
      ['Moons', '0'],
    ],
  },
  {
    name: 'Venus',
    radius: 0.52,
    z: 0.4,
    type: 1,
    misc: [0, 1.4, 0.04, 0],
    colorA: [0.85, 0.65, 0.35],
    colorB: [0.55, 0.35, 0.15],
    colorC: [0.95, 0.85, 0.65],
    atmo: [0.9, 0.8, 0.6, 0.45],
    tilt: 177,
    epithet: 'The Morning Star',
    blurb:
      'Wrapped in crushing sulfuric clouds that trap heat until lead would melt — the hottest world in the system.',
    stats: [
      ['Distance', '108.2M km'],
      ['Day', '243 days'],
      ['Moons', '0'],
    ],
  },
  {
    name: 'Earth',
    radius: 0.55,
    z: 1.1,
    type: 2,
    misc: [0, 1.0, 0.06, 0],
    colorA: [0.05, 0.22, 0.45],
    colorB: [0.2, 0.42, 0.18],
    colorC: [1, 1, 1],
    atmo: [0.35, 0.6, 1.0, 0.9],
    tilt: 23.4,
    epithet: 'The Blue Marble',
    blurb:
      'Third from the Sun and the only world known to hold life. One orbit takes 365.25 days; one spin, 23.9 hours — and it never stops moving.',
    stats: [
      ['Distance', '1 AU'],
      ['Day', '23.9 h'],
      ['Moons', '1'],
    ],
  },
  {
    name: 'Mars',
    radius: 0.4,
    z: -0.2,
    type: 0,
    misc: [0, 0, 0.06, 0],
    colorA: [0.75, 0.38, 0.2],
    colorB: [0.45, 0.18, 0.08],
    colorC: [0.85, 0.55, 0.35],
    atmo: [0.9, 0.5, 0.3, 0.25],
    tilt: 25.2,
    epithet: 'The Red Planet',
    blurb:
      "A rust-colored desert holding the system's tallest volcano and deepest canyon — humanity's next doorstep.",
    stats: [
      ['Distance', '227.9M km'],
      ['Day', '24.6 h'],
      ['Moons', '2'],
    ],
  },
  {
    name: 'Jupiter',
    radius: 1.75,
    z: -1.4,
    type: 3,
    misc: [11, 1.6, 0.11, 1],
    colorA: [0.85, 0.76, 0.62],
    colorB: [0.62, 0.42, 0.26],
    colorC: [0.93, 0.88, 0.78],
    atmo: [0.85, 0.7, 0.5, 0.3],
    tilt: 3.1,
    epithet: 'The Giant of Giants',
    blurb:
      'Bigger than every other planet combined; its Great Red Spot is a storm two Earths wide, raging for centuries.',
    stats: [
      ['Distance', '778.5M km'],
      ['Day', '9.9 h'],
      ['Moons', '95'],
    ],
  },
  {
    name: 'Saturn',
    radius: 1.5,
    z: -2.6,
    type: 4,
    misc: [9, 1.0, 0.1, 0],
    colorA: [0.82, 0.72, 0.52],
    colorB: [0.62, 0.52, 0.36],
    colorC: [0.9, 0.83, 0.66],
    atmo: [0.85, 0.75, 0.55, 0.25],
    tilt: 26.7,
    epithet: 'Lord of the Rings',
    blurb:
      'Billions of icy rocks — dust grains to houses — in rings a million km wide yet barely ten metres thick.',
    stats: [
      ['Distance', '1.43B km'],
      ['Day', '10.7 h'],
      ['Moons', '146'],
    ],
  },
  {
    name: 'Uranus',
    radius: 1.02,
    z: -3.8,
    type: 5,
    misc: [4, 0.4, 0.05, 0],
    colorA: [0.62, 0.83, 0.85],
    colorB: [0.42, 0.65, 0.7],
    colorC: [0.8, 0.93, 0.94],
    atmo: [0.6, 0.85, 0.9, 0.45],
    tilt: 97.8,
    epithet: 'The Sideways World',
    blurb:
      'Knocked onto its side long ago, it rolls around the Sun with seasons that each last 21 years.',
    stats: [
      ['Distance', '2.87B km'],
      ['Day', '17.2 h'],
      ['Moons', '28'],
    ],
  },
  {
    name: 'Neptune',
    radius: 0.98,
    z: -5.0,
    type: 5,
    misc: [5, 0.7, 0.06, 0],
    colorA: [0.2, 0.35, 0.8],
    colorB: [0.1, 0.18, 0.55],
    colorC: [0.55, 0.7, 0.95],
    atmo: [0.3, 0.45, 1.0, 0.7],
    tilt: 28.3,
    epithet: 'The Windy Deep',
    blurb:
      'The farthest world, where supersonic winds tear through frigid blue clouds at 2,000 km/h.',
    stats: [
      ['Distance', '4.5B km'],
      ['Day', '16.1 h'],
      ['Moons', '16'],
    ],
  },
]

export const ROMAN = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ']

/* -------- shared GLSL: seam-free 3D value noise + per-type surface -------- */

export const GLSL_NOISE3 = `
float hash31(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec3 x){
  vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(hash31(i+vec3(0,0,0)),hash31(i+vec3(1,0,0)),f.x),
                 mix(hash31(i+vec3(0,1,0)),hash31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash31(i+vec3(0,0,1)),hash31(i+vec3(1,0,1)),f.x),
                 mix(hash31(i+vec3(0,1,1)),hash31(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm3(vec3 p){ float v=0.0,a=0.5; for(int i=0;i<5;i++){ v+=a*vnoise(p); p=p*2.03+vec3(11.1,7.3,5.7); a*=0.5; } return v; }
`

// expects uniforms: uType, uMisc(vec4), uCA, uCB, uCC
export const GLSL_PLANET_SURFACE = `
vec3 planetColor(vec3 n){
  float lat = asin(clamp(n.y,-1.0,1.0));
  vec3 p = n * 3.0;
  if (uType < 0.5) {                 // rocky (Mercury, Mars)
    float w = fbm3(p*1.4);
    float m = fbm3(p*1.9 + w*1.5);
    float ridge = 1.0 - abs(2.0*fbm3(p*3.4 + w) - 1.0);
    vec3 c = mix(uCB, uCA, clamp(m*1.5,0.0,1.0));
    return c + uCC*pow(ridge,4.0)*0.4;
  } else if (uType < 1.5) {          // venus
    float w = fbm3(p*1.2);
    float sw = fbm3(p*1.7 + w*uMisc.y*1.4);
    vec3 c = mix(uCB, uCA, smoothstep(0.2,0.8,sw));
    return c + uCC*pow(sw,3.0)*0.55;
  } else if (uType < 3.5) {          // gas giants (Jupiter, Saturn)
    float w1 = fbm3(p*1.5);
    float w2 = fbm3(p*3.0 + w1*2.0);
    float band = 0.5 + 0.5*sin(lat*uMisc.x + (w1*1.4 + w2*0.8)*uMisc.y*1.4);
    band = pow(band,1.2);
    vec3 c = mix(uCB, uCA, band);
    c += uCC*pow(w2,2.2)*0.45;
    if (uMisc.w > 0.5) {             // Great Red Spot
      float lon = atan(n.x, n.z);
      vec2 sp = vec2(lon-0.9, (lat+0.32)*2.4);
      c = mix(c, vec3(0.72,0.26,0.14), exp(-dot(sp,sp)*14.0)*0.85);
    }
    return c;
  } else {                          // ice giants (Uranus, Neptune)
    float w = fbm3(p*1.3);
    float band = 0.5 + 0.5*sin(lat*uMisc.x + (fbm3(p+w)-0.5)*uMisc.y*3.0);
    vec3 c = mix(uCB, uCA, 0.3 + band*0.55);
    return c + uCC*pow(fbm3(p*2.0+w),2.0)*0.3;
  }
}
`
