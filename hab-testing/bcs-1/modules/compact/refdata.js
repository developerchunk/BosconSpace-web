// Reference values for the Compactness view that no data/*.json file holds. Every value is copied from
// satellite/research/09-compactness-and-benchmarks.md (and 08 where stated) with the tag and source printed there.
// BCS-1 values are NOT here: they are computed in the view from ctx.data. No em dash anywhere (project rule).

// SpaceX Rideshare Payload User's Guide v11 (Aug 2026), Appendix A, read by eye from raster figures (research/09 s3) [P].
// X_PL is the height above the interface, Y_PL the width (at the interface, then at the arc), Z_PL the in-plane length. mm.
export const RIDESHARE = {
  src: "[P] SpaceX Rideshare Payload User's Guide v11, Appendix A, read by eye from raster figures (research/09 s3)",
  plates: [
    { key: 'quarter', name: 'Quarter plate', z: 482.60, x: 1023.12, yInt: 528.68, yArc: 986.25, used: '8 in, 15 in' },
    { key: 'half', name: 'Half plate', z: 1168.40, x: 1023.12, yInt: 528.68, yArc: 986.25, used: '8 in, 15 in, 4-point 16 in wide' },
    { key: 'halfxl', name: 'Half XL plate', z: 1168.40, x: 1475.59, yInt: 556.35, yArc: 1535.54, used: '15 in, 4-point 16 in wide' },
    { key: 'full', name: 'Full plate', z: 1168.40, x: 1040.55, yInt: 1207.05, yArc: 2106.14, used: '24 in, 4-point 20 x 20 to 40 x 40 in' },
    { key: 'xl', name: 'XL plate', z: 1168.40, x: 1485.90, yInt: 1262.03, yArc: 3030.86, used: '24 in, 4-point' },
  ],
  caveat: 'The plate volumes are drawn as straight-flanked prisms between the printed interface and arc widths; the real volume is a sector of radius 2,247.9 mm and its width at a given height is not printed. The height of the 4-point release hardware is not given in the guide, and no CAD clearance run was made (research/09 s3).',
};

// Electrical specific power of 14 to 120 kg satellites on their own published basis (research/09 s2b, s5).
export const POWER_BENCH = [
  { name: 'Planet Pelican', w: [600, 600], kg: [120, 120], basis: 'generation; bus mass only', tag: 'S', note: 'eoPortal; the page contradicts itself on mass [U]' },
  { name: 'TakeMe2Space MOI-1A', w: [67.2, 67.2], kg: [14, 14], basis: 'peak solar', tag: 'P', note: 'tm2.space (fetch)' },
  { name: 'NSIL IMS-1', w: [330, 330], kg: [83, 83], basis: 'EOL, one string failed', tag: 'P', note: 'NSIL sheet; mass from a search summary [U]' },
  { name: 'Corvus-XL', w: [300, 300], kg: [80, 100], basis: 'orbit-average (product sheet)', tag: 'S', note: 'astrodigital.com [P] power, eoPortal [S] mass' },
  { name: 'Corvus-Micro', w: [70, 70], kg: [22.5, 22.5], basis: 'orbit-average, if 70 W is for 22.5 kg', tag: 'U', note: 'column meaning unclear (research/09 s6)' },
  { name: 'Starcloud-1', w: [70, 100], kg: [60, 60], basis: 'bus power', tag: 'U', note: 'research/01; no envelope published' },
  { name: 'SkySat generation A', w: [120, 120], kg: [83, 83], basis: 'orbit-average', tag: 'S', note: 'eoPortal' },
];

// Peak FP8 dense compute per kg (research/09 s4, s5). NVIDIA prints sparse figures; all are halved to dense there.
export const COMPUTE_BENCH = [
  { name: 'H100 NVL card alone', tflops: [1670.5, 1670.5], kg: [1.214, 1.214], tag: 'C', note: 'card only: no host, power or cooling (NVL brief p.4 [P])' },
  { name: 'HGX H100 8-GPU baseboard', tflops: [15831, 15831], kg: [24, 24], tag: 'P', note: '8 x 1,978.9 TFLOPS [C]; baseboard only' },
  { name: 'DGX H100 (8 GPUs, CPUs, PSUs)', tflops: [15831, 15831], kg: [130.45, 130.45], tag: 'P', note: 'no building, grid or chillers' },
  { name: 'Starcloud-1 (one H100, 60 kg)', tflops: [1513, 1978.9], kg: [60, 60], tag: 'U', note: 'PCIe 1,513 or SXM 1,978.9 TFLOPS; variant undisclosed' },
  { name: 'TakeMe2Space MOI-1A (INT8 TOPS)', tflops: [117, 117], kg: [14, 14], tag: 'U', note: 'INT8 TOPS, not FP8: a different precision' },
];

// research/08 verdict and section 3 (array packaging, BOL power over stowed volume).
export const PACKAGING = {
  nasa_soa_kw_m3: { v: 10, tag: 'P', src: 'NASA rigid-array state of the art (Mercer 2014 slide 3; GRC 2014 p.3)' },
  flexible_kw_m3: { v: [33, 40], tag: 'P', src: 'UltraFlex NGU above 33 [P, ST8 paper]; ROSA 40 typical [S]' },
  jpl_flexible_kw_m3: { v: 53.5, tag: 'P', src: 'JPL EESP 2017 p.5' },
  bol_w_m2_note: '275 W/m2 BOL is 70 % of the 392 W/m2 cell-interconnect-coverglass density (research/07 s8) [A]',
  hinge_conductance: { best_w_k: 0.63, need_w_k: 228, tag: 'P', src: 'best measured flexible thermal hinge 0.63 W/K; 455 W at 2 K needs 228 W/K (research/08 s8)' },
  origami_gap: { text: 'membrane-hinge origami needs valley gaps of at least 2t; the rigid-foldable builds needed 10t to 14t (research/08 s4)', tag: 'P' },
  flasher_penalty: { v: 2.9, tag: 'C', src: 'the thick flasher prototype needs 2.9 times our stack volume per area (research/08 s3)' },
};
