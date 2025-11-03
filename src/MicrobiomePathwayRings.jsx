import React, { useState, useMemo, useRef, useEffect } from "react";

// ------------------ domain data ------------------
const BASE = {
  taxa: [
    "Bacteroides",
    "Prevotella",
    "Faecalibacterium",
    "Roseburia",
    "Ruminococcus",
    "Akkermansia",
    "Bifidobacterium",
    "Blautia",
    "Alistipes",
    "Escherichia/Shigella",
  ],
  proteins: [
    "Butyryl-CoA dehydrogenase",
    "Acetate kinase (AckA)",
    "Phosphotransacetylase",
    "Propionate CoA-transferase",
    "Bile salt hydrolase (BSH)",
    "Mucin-degrading enzymes",
    "Succinate dehydrogenase",
    "Tryptophanase (TnaA)",
  ],
  metabolites: [
    "Butyrate",
    "Acetate",
    "Propionate",
    "Lactate",
    "Succinate",
    "Formate",
    "Indole",
    "Secondary bile acids",
    "TMA/TMAO",
  ],
};

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function makeCurve(a, b) {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const nx = -dy;
  const ny = dx;
  const c1x = mx + nx * 0.04;
  const c1y = my + ny * 0.04;
  return `M ${a.x},${a.y} Q ${c1x},${c1y} ${b.x},${b.y}`;
}

// 三种线的颜色
const LINK_COLORS = {
  direct: "rgba(99,102,241,0.7)",       // 蓝调
  pathway: "rgba(0,0,0,0.45)",          // 深灰/黑
  kegg: "rgba(239,68,68,0.9)",          // 红
};

// 简单提示库
const PATHWAY_HINTS = [
  { key: "Butyrate", text: "SCFA / butyrate-producing pathway (acetyl-CoA → butyryl-CoA → butyrate)" },
  { key: "Acetate", text: "Acetate / acetyl-CoA pathway" },
  { key: "Propionate", text: "Propionate metabolism (succinate or acrylate route)" },
  { key: "bile", text: "Bile acid transformation (BSH, 7α-dehydroxylase)" },
  { key: "Indole", text: "Tryptophan → indole via TnaA" },
  { key: "Lactate", text: "Lactate interconversion / cross-feeding" },
];

export default function MicrobiomePathwayRings({ width = 1200, height = 720 }) {
  const svgRef = useRef(null);

  // rotations
  const [rotTaxa, setRotTaxa] = useState(0);
  const [rotProt, setRotProt] = useState(0);
  const [rotMeta, setRotMeta] = useState(0);

  const [hoverLink, setHoverLink] = useState(null);
  const [selectedLink, setSelectedLink] = useState(null);

  // user-resized node sizes
  const [nodeSizes, setNodeSizes] = useState({});

  const cx = width / 2;
  const baseY = height / 2;

  // three horizontal plates, slight tilt, spaced
  const taxaY = baseY - 115;
  const protY = baseY;
  const metaY = baseY + 115;

  const taxaRx = 260, taxaRy = 85;
  const protRx = 230, protRy = 78;
  // metabolite plate larger than taxa plate
  const metaRx = 300, metaRy = 92;

  // 1) generate nodes (named + random fillers)
  const { taxaNodes, protNodes, metaNodes } = useMemo(() => {
    const taxaTotal = 58;
    const protTotal = 48;
    const metaTotal = 55;

    const namedTaxa = BASE.taxa.map((name, i) => ({
      id: `tax_${i}`,
      name,
      layer: "taxa",
      size: 11 + Math.random() * 4,
      isNamed: true,
    }));
    const namedProt = BASE.proteins.map((name, i) => ({
      id: `prot_${i}`,
      name,
      layer: "prot",
      size: 7 + Math.random() * 3,
      isNamed: true,
    }));
    const namedMeta = BASE.metabolites.map((name, i) => ({
      id: `met_${i}`,
      name,
      layer: "meta",
      size: 12 + Math.random() * 4,
      isNamed: true,
    }));

    function fillLayer(total, named, layer, sizeRange) {
      const arr = [];
      const namedCount = named.length;
      named.forEach((n, idx) => {
        arr.push({
          ...n,
          baseAngle: (idx / namedCount) * Math.PI * 2,
          radialFactor: 1.0,
        });
      });
      for (let i = namedCount; i < total; i++) {
        arr.push({
          id: `${layer}_auto_${i}`,
          name: "",
          layer,
          size: rand(sizeRange[0], sizeRange[1]),
          isNamed: false,
          baseAngle: Math.random() * Math.PI * 2,
          radialFactor: rand(0.35, 0.95),
        });
      }
      return arr;
    }

    return {
      taxaNodes: fillLayer(taxaTotal, namedTaxa, "taxa", [3.5, 7.5]),
      protNodes: fillLayer(protTotal, namedProt, "prot", [2.8, 5.8]),
      metaNodes: fillLayer(metaTotal, namedMeta, "meta", [4, 8]),
    };
  }, []);

  // 2) project nodes to 3 plates
  const positions = useMemo(() => {
    const pos = new Map();

    function place(nodes, cx, cy, rx, ry, rot) {
      nodes.forEach((n) => {
        const angle = n.baseAngle + rot;
        const rf = n.radialFactor ?? 1.0;
        const x = cx + rx * rf * Math.cos(angle);
        const y = cy + ry * rf * Math.sin(angle);
        pos.set(n.id, { x, y });
      });
    }

    place(taxaNodes, cx, taxaY, taxaRx, taxaRy, rotTaxa);
    place(protNodes, cx, protY, protRx, protRy, rotProt);
    place(metaNodes, cx, metaY, metaRx, metaRy, rotMeta);

    return pos;
  }, [
    taxaNodes,
    protNodes,
    metaNodes,
    cx,
    taxaY,
    protY,
    metaY,
    taxaRx,
    taxaRy,
    protRx,
    protRy,
    metaRx,
    metaRy,
    rotTaxa,
    rotProt,
    rotMeta,
  ]);

  // 3) build links with 3 types
  const links = useMemo(() => {
    const all = [];

    // helper: src → tgt, pathway-supported
    function connectAllPathway(srcArr, tgtArr, label) {
      const tLen = tgtArr.length;
      srcArr.forEach((s, idx) => {
        const t1 = tgtArr[idx % tLen];
        all.push({
          source: s.id,
          target: t1.id,
          label,
          kind: "pathway",
        });
        if (s.isNamed && tLen > 2) {
          const t2 = tgtArr[(idx + 3) % tLen];
          all.push({
            source: s.id,
            target: t2.id,
            label: label + " (alt)",
            kind: "pathway",
          });
        }
      });
    }

    // helper: direct associations (taxon -> metabolite)
    function connectAllDirect(srcArr, tgtArr, label) {
      const tLen = tgtArr.length;
      srcArr.forEach((s, idx) => {
        const t1 = tgtArr[idx % tLen];
        all.push({
          source: s.id,
          target: t1.id,
          label,
          kind: "direct",
        });
      });
    }

    // 3.1 taxa → protein: pathway-supported
    connectAllPathway(taxaNodes, protNodes, "Taxon → gut protein/pathway");

    // 3.2 protein → metabolite: pathway-supported
    connectAllPathway(protNodes, metaNodes, "Protein/pathway → metabolite");

    // 3.3 named taxa → metabolite: direct association
    connectAllDirect(
      taxaNodes.filter((n) => n.isNamed),
      metaNodes,
      "Taxon → metabolite"
    );

    // 3.4 metabolite internal links: direct
    const metaIds = metaNodes.map((m) => m.id);
    for (let i = 0; i < metaIds.length; i++) {
      const a = metaIds[i];
      const b = metaIds[(i + 1) % metaIds.length];
      all.push({
        source: a,
        target: b,
        label: "Metabolite ↔ metabolite interconversion",
        kind: "direct",
        isMetaInternal: true,
      });
    }

    // 3.5 KEGG-annotated links (manually add a few)
    // prot → Butyrate
    const butProt = protNodes.find((p) => p.name?.includes("Butyryl-CoA"));
    const butMet = metaNodes.find((m) => m.name === "Butyrate");
    if (butProt && butMet) {
      all.push({
        source: butProt.id,
        target: butMet.id,
        label: "Butyrate metabolism (KEGG)",
        kind: "kegg",
        kegg: "map00650",
      });
    }
    // BSH → Secondary bile acids
    const bshProt = protNodes.find((p) => p.name?.includes("Bile salt hydrolase"));
    const bileMet = metaNodes.find((m) => m.name?.includes("Secondary bile acids"));
    if (bshProt && bileMet) {
      all.push({
        source: bshProt.id,
        target: bileMet.id,
        label: "Bile acid transformation (KEGG)",
        kind: "kegg",
        kegg: "map00120",
      });
    }

    // 兜底：保证每层都有至少一条
    function ensureAtLeastOne(layerNodes, nextLayerNodes, label, kind) {
      const linked = new Set(all.map((l) => l.source));
      layerNodes.forEach((n, idx) => {
        if (!linked.has(n.id)) {
          const t = nextLayerNodes[idx % nextLayerNodes.length];
          all.push({
            source: n.id,
            target: t.id,
            label,
            kind,
          });
        }
      });
    }
    ensureAtLeastOne(taxaNodes, protNodes, "Taxon → protein (auto)", "pathway");
    ensureAtLeastOne(protNodes, metaNodes, "Protein → metabolite (auto)", "pathway");

    return all;
  }, [taxaNodes, protNodes, metaNodes]);

  // 4) drag to rotate
  function useDragRotate(setter) {
    const gRef = useRef(null);
    useEffect(() => {
      const g = gRef.current;
      if (!g) return;
      let dragging = false;
      let startAngle = 0;

      const onDown = (e) => {
        const rect = svgRef.current.getBoundingClientRect();
        const x = e.clientX - rect.left - cx;
        const y = e.clientY - rect.top - baseY;
        startAngle = Math.atan2(y, x);
        dragging = true;
      };
      const onMove = (e) => {
        if (!dragging) return;
        const rect = svgRef.current.getBoundingClientRect();
        const x = e.clientX - rect.left - cx;
        const y = e.clientY - rect.top - baseY;
        const a = Math.atan2(y, x);
        const diff = a - startAngle;
        setter((prev) => prev + diff);
        startAngle = a;
      };
      const onUp = () => (dragging = false);

      g.addEventListener("mousedown", onDown);
      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
      return () => {
        g.removeEventListener("mousedown", onDown);
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };
    }, [setter]);
    return gRef;
  }

  const taxaRef = useDragRotate(setRotTaxa);
  const protRef = useDragRotate(setRotProt);
  const metaRef = useDragRotate(setRotMeta);

  // 5) depth-sorted links
  const depthSortedLinks = useMemo(() => {
    return links
      .map((l, idx) => {
        const s = positions.get(l.source);
        const t = positions.get(l.target);
        if (!s || !t) return null;
        const depth = (s.y + t.y) / 2;
        return { ...l, _idx: idx, s, t, depth };
      })
      .filter(Boolean)
      .sort((a, b) => a.depth - b.depth);
  }, [links, positions]);

  // node wheel resize
  const handleWheelNode = (e, nodeId) => {
    e.preventDefault();
    e.stopPropagation();
    setNodeSizes((prev) => {
      const current = prev[nodeId] ?? 0;
      const delta = e.deltaY > 0 ? -1 : 1;
      const next = Math.min(30, Math.max(-3, current + delta));
      return { ...prev, [nodeId]: next };
    });
  };

  // render layer
  function renderLayerNodes(nodes, ref, colorNamed, colorPlain) {
    const withPos = nodes
      .map((n) => {
        const p = positions.get(n.id);
        return p ? { ...n, p } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.p.y - b.p.y); // back first

    return (
      <g ref={ref} style={{ cursor: "grab" }}>
        {withPos.map((n, idx) => {
          const isBack = idx < withPos.length * 0.5;
          const baseOpacity = n.isNamed ? 1 : isBack ? 0.55 : 0.9;
          const offset = nodeSizes[n.id] ?? 0;
          const finalSize = Math.max(2, n.size + offset);
          return (
            <g key={n.id} transform={`translate(${n.p.x},${n.p.y})`} opacity={baseOpacity}>
              <circle
                r={finalSize}
                fill={n.isNamed ? colorNamed : colorPlain}
                stroke="rgba(0,0,0,0.18)"
                strokeWidth={n.isNamed ? 0.8 : 0.3}
                onWheel={(e) => handleWheelNode(e, n.id)}
              />
              {n.isNamed ? (
                <text x={finalSize + 4} y={4} fill="#000" fontSize={10}>
                  {n.name}
                </text>
              ) : null}
            </g>
          );
        })}
      </g>
    );
  }

  // info panel text
  function getLinkInfo(linkObj) {
    if (!linkObj) return null;
    const label = linkObj.label || "";
    const kegg = linkObj.kegg;
    // try match a hint
    let best = null;
    PATHWAY_HINTS.forEach((p) => {
      if (
        label.toLowerCase().includes(p.key.toLowerCase()) ||
        linkObj.target.toLowerCase().includes(p.key.toLowerCase())
      ) {
        best = p.text;
      }
    });
    const base = best || "Possible microbial metabolic transformation or host-supported pathway.";
    if (kegg) {
      return base + ` (KEGG: ${kegg})`;
    }
    return base;
  }

  return (
    <div style={{ display: "flex", justifyContent: "center" }}>
      <svg
        ref={svgRef}
        width={width}
        height={height}
        style={{ background: "#ffffff", borderRadius: 16, border: "1px solid #ddd" }}
      >
        <text x={cx} y={30} fill="#000" textAnchor="middle" fontSize={16}>
          Side-view 3-layer gut microbiome – proteome – metabolome mapping
        </text>

        {/* links */}
        <g>
          {depthSortedLinks.map((l, order) => {
            const isHover = hoverLink === l._idx;
            const isSelected = selectedLink === l._idx;
            const baseOpacity = 0.35 + 0.65 * (order / depthSortedLinks.length);
            const stroke =
              l.kind === "direct"
                ? LINK_COLORS.direct
                : l.kind === "kegg"
                ? LINK_COLORS.kegg
                : LINK_COLORS.pathway;
            return (
              <path
                key={l._idx}
                d={makeCurve(l.s, l.t)}
                fill="none"
                stroke={isHover || isSelected ? "#111" : stroke}
                strokeWidth={isHover || isSelected ? 3 : 1.25}
                strokeOpacity={isHover || isSelected ? 1 : baseOpacity}
                onMouseEnter={() => setHoverLink(l._idx)}
                onMouseLeave={() => setHoverLink(null)}
                onClick={() => setSelectedLink(l._idx)}
              />
            );
          })}
        </g>

        {/* nodes */}
        {renderLayerNodes(taxaNodes, taxaRef, "#1d7ed6", "rgba(29,126,214,0.9)")}
        {renderLayerNodes(protNodes, protRef, "#8bc34a", "rgba(139,195,74,0.9)")}
        {renderLayerNodes(metaNodes, metaRef, "#ff7043", "rgba(255,112,67,0.9)")}

        {/* info panel for hover / selected */}
        {(selectedLink !== null || hoverLink !== null) && (
          <g>
            <rect
              x={width - 360}
              y={height - 140}
              width={340}
              height={120}
              rx={10}
              fill="rgba(255,255,255,0.95)"
              stroke="rgba(0,0,0,0.12)"
            />
            {(() => {
              const idx = selectedLink !== null ? selectedLink : hoverLink;
              const l = links[idx];
              const info = getLinkInfo(l);
              return (
                <>
                  <text x={width - 340} y={height - 118} fill="#000" fontSize={11}>
                    {l.kind === "kegg"
                      ? "KEGG-supported link"
                      : l.kind === "pathway"
                      ? "Pathway-supported link"
                      : "Direct association link"}
                  </text>
                  <text x={width - 340} y={height - 98} fill="#000" fontSize={11}>
                    From: {l.source}
                  </text>
                  <text x={width - 340} y={height - 82} fill="#000" fontSize={11}>
                    To: {l.target}
                  </text>
                  {l.kegg ? (
                    <text x={width - 340} y={height - 66} fill="#000" fontSize={11}>
                      KEGG: {l.kegg}
                    </text>
                  ) : null}
                  <text x={width - 340} y={height - 48} fill="#000" fontSize={10}>
                    {info}
                  </text>
                </>
              );
            })()}
          </g>
        )}
      </svg>
    </div>
  );
}