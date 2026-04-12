import { useCallback, useMemo, useState } from "react";
import {
  ReactFlow,
  Node,
  Edge,
  Background,
  Controls,
  MiniMap,
  useNodesState,
  useEdgesState,
  BackgroundVariant,
  MarkerType,
  Handle,
  Position,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { type KnowledgeGraph as KGData } from "@/lib/knowledge-graph";
import { Loader2, Network, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

interface KnowledgeGraphProps {
  graph: KGData | null;
  isExtracting: boolean;
  onExtract: () => void;
  onConceptClick?: (label: string) => void;
  hasDocuments: boolean;
}

/* ─── Custom concept node ─── */
function ConceptNode({ data, selected }: NodeProps<Node<{ label: string; highlighted: boolean }>>) {
  return (
    <div
      className={`
        px-4 py-2.5 rounded border font-mono-data text-xs cursor-pointer
        transition-all duration-200 max-w-[160px] text-center leading-tight
        ${selected || data.highlighted
          ? "bg-primary text-primary-foreground border-primary shadow-md scale-105"
          : "bg-card text-foreground border-border hover:border-primary/60 hover:shadow-sm"
        }
      `}
    >
      <Handle type="target" position={Position.Top} className="!bg-primary !w-2 !h-2 !border-0" />
      <span>{data.label}</span>
      <Handle type="source" position={Position.Bottom} className="!bg-primary !w-2 !h-2 !border-0" />
    </div>
  );
}

const nodeTypes = { concept: ConceptNode };

/* ─── Layout: simple force-directed-like circle layout ─── */
function layoutNodes(graph: KGData): Node[] {
  const count = graph.nodes.length;
  if (count === 0) return [];

  const centerX = 400;
  const centerY = 250;
  const radius = Math.max(150, count * 30);

  return graph.nodes.map((n, i) => {
    const angle = (2 * Math.PI * i) / count - Math.PI / 2;
    return {
      id: n.id,
      type: "concept",
      position: {
        x: centerX + radius * Math.cos(angle),
        y: centerY + radius * Math.sin(angle),
      },
      data: { label: n.label, highlighted: false },
    };
  });
}

function buildEdges(graph: KGData): Edge[] {
  return graph.edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    label: e.label,
    type: "default",
    animated: false,
    style: { stroke: "hsl(228 100% 40%)", strokeWidth: 1.5 },
    labelStyle: { fontSize: 10, fontFamily: "'Space Mono', monospace", fill: "hsl(0 0% 40%)" },
    labelBgStyle: { fill: "hsl(34 20% 90%)", fillOpacity: 0.9 },
    labelBgPadding: [4, 2] as [number, number],
    markerEnd: { type: MarkerType.ArrowClosed, color: "hsl(228 100% 40%)", width: 14, height: 14 },
  }));
}

export function KnowledgeGraphSection({
  graph,
  isExtracting,
  onExtract,
  onConceptClick,
  hasDocuments,
}: KnowledgeGraphProps) {
  const initialNodes = useMemo(() => (graph ? layoutNodes(graph) : []), [graph]);
  const initialEdges = useMemo(() => (graph ? buildEdges(graph) : []), [graph]);

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [selectedNode, setSelectedNode] = useState<string | null>(null);

  // Re-sync when graph changes
  useMemo(() => {
    if (graph) {
      setNodes(layoutNodes(graph));
      setEdges(buildEdges(graph));
      setSelectedNode(null);
    }
  }, [graph]);

  const handleNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      const clickedId = node.id;
      const isDeselect = selectedNode === clickedId;
      setSelectedNode(isDeselect ? null : clickedId);

      // Find connected node IDs
      const connectedIds = new Set<string>();
      if (!isDeselect) {
        connectedIds.add(clickedId);
        (graph?.edges || []).forEach((e) => {
          if (e.source === clickedId) connectedIds.add(e.target);
          if (e.target === clickedId) connectedIds.add(e.source);
        });
      }

      // Update node highlighting
      setNodes((nds) =>
        nds.map((n) => ({
          ...n,
          data: {
            ...n.data,
            highlighted: isDeselect ? false : connectedIds.has(n.id),
          },
        }))
      );

      // Update edge styling
      setEdges((eds) =>
        eds.map((e) => ({
          ...e,
          animated: !isDeselect && (e.source === clickedId || e.target === clickedId),
          style: {
            ...e.style,
            strokeWidth:
              isDeselect || e.source === clickedId || e.target === clickedId ? 2 : 1,
            opacity: isDeselect ? 1 : connectedIds.has(e.source) && connectedIds.has(e.target) ? 1 : 0.2,
          },
        }))
      );

      // Trigger concept exploration
      if (!isDeselect && onConceptClick) {
        onConceptClick(node.data.label as string);
      }
    },
    [selectedNode, graph, onConceptClick, setNodes, setEdges]
  );

  if (!hasDocuments) return null;

  return (
    <section>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xs font-bold uppercase tracking-[0.15em] text-muted-foreground flex items-center gap-2">
          <Network className="h-3.5 w-3.5" />
          Document Knowledge Map
        </h2>
        <Button
          variant="outline"
          size="sm"
          onClick={onExtract}
          disabled={isExtracting}
          className="text-xs gap-1.5"
        >
          {isExtracting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          {graph ? "Regenerate Map" : "Generate Map"}
        </Button>
      </div>

      {isExtracting && !graph && (
        <div className="flex flex-col items-center justify-center py-16 gap-3 border border-border rounded-md bg-card">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground font-mono-data">
            Extracting concepts and relationships...
          </p>
        </div>
      )}

      {graph && graph.nodes.length > 0 && (
        <div className="border border-border rounded-md bg-card overflow-hidden" style={{ height: 500 }}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeClick={handleNodeClick}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.3 }}
            minZoom={0.3}
            maxZoom={2}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="hsl(34 12% 78%)" />
            <Controls
              showInteractive={false}
              className="!bg-card !border-border !shadow-none [&>button]:!bg-card [&>button]:!border-border [&>button]:!text-foreground"
            />
            <MiniMap
              nodeColor="hsl(228 100% 40%)"
              maskColor="hsl(34 20% 90% / 0.8)"
              className="!bg-card !border-border"
            />
          </ReactFlow>
        </div>
      )}

      {graph && graph.nodes.length === 0 && (
        <div className="text-center py-8 border border-border rounded-md bg-card">
          <p className="text-sm text-muted-foreground">
            No concepts could be extracted. Try with a different document.
          </p>
        </div>
      )}

      {selectedNode && graph && (
        <p className="text-xs text-muted-foreground mt-2 font-mono-data">
          Click a node to explore that concept via the RAG system
        </p>
      )}
    </section>
  );
}
