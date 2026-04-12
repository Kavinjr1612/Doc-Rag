import { generateAnswer } from "./ai";
import { getRepresentativePassages } from "./local-rag";

export interface ConceptNode {
  id: string;
  label: string;
  description?: string;
}

export interface ConceptEdge {
  id: string;
  source: string;
  target: string;
  label: string;
}

export interface KnowledgeGraph {
  nodes: ConceptNode[];
  edges: ConceptEdge[];
}

function buildExtractionPrompt(context: string): string {
  return `Document content:
${context}

Instruction:
Analyze the document and extract key concepts and their relationships.

Return ONLY valid JSON in this exact format (no markdown, no explanation):
{"nodes":[{"id":"concept_1","label":"Concept Name"}],"edges":[{"source":"concept_1","target":"concept_2","label":"relationship"}]}

Rules:
- Extract 5-15 important concepts (topics, entities, themes)
- Extract relationships between them (e.g. "includes", "depends on", "is part of", "relates to")
- Use short lowercase IDs like concept_1, concept_2
- Use clear, concise labels (1-4 words)
- Edge labels should be 1-3 words describing the relationship
- Return ONLY the JSON object, nothing else`;
}

export async function extractKnowledgeGraph(
  filterDocIds: string[] | undefined,
  modelId: string,
  temperature: number
): Promise<KnowledgeGraph> {
  const passages = getRepresentativePassages(filterDocIds, 10);
  if (passages.length === 0) {
    return { nodes: [], edges: [] };
  }

  const context = passages.join("\n\n---\n\n");
  const prompt = buildExtractionPrompt(context);
  const raw = await generateAnswer(prompt, modelId, temperature);

  // Try to parse JSON from the response
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error("Could not extract graph data from AI response");
  }

  try {
    let jsonStr = jsonMatch[0].replace(/,\s*([\}\]])/g, '$1'); // clean internal trailing commas
    const parsed = JSON.parse(jsonStr);
    const nodes: ConceptNode[] = (parsed.nodes || []).map((n: any) => ({
      id: String(n.id),
      label: String(n.label),
      description: n.description ? String(n.description) : undefined,
    }));

    const nodeIds = new Set(nodes.map((n) => n.id));
    const edges: ConceptEdge[] = (parsed.edges || [])
      .filter((e: any) => nodeIds.has(String(e.source)) && nodeIds.has(String(e.target)))
      .map((e: any, i: number) => ({
        id: `edge_${i}`,
        source: String(e.source),
        target: String(e.target),
        label: String(e.label),
      }));

    return { nodes, edges };
  } catch {
    throw new Error("Failed to parse knowledge graph JSON");
  }
}
