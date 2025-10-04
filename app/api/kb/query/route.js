import { bedrockRuntime, RetrieveAndGenerateCommand } from "@/lib/aws";
import { requireSession } from "@/lib/auth/session";

export async function POST(req) {
  try {
    await requireSession(); // protect like other APIs

    const { question, filters } = await req.json();

    if (!question || typeof question !== "string") {
      return new Response(
        JSON.stringify({ ok: false, error: "question is required" }),
        { status: 400 }
      );
    }

    // Optional: map your UI filters -> metadata filter here (sender/date/etc.)
    // For a minimal first pass, skip metadata filters and just retrieve broadly.
    // You can narrow with vectorSearchConfiguration.filter once you're ready.

    const resp = await bedrockRuntime.send(
      new RetrieveAndGenerateCommand({
        input: { text: question },
        retrieveAndGenerateConfiguration: {
          type: "KNOWLEDGE_BASE", // <-- REQUIRED
          knowledgeBaseConfiguration: {
            knowledgeBaseId: process.env.KB_ID,
            modelArn: process.env.KB_MODEL_ARN,
            // retrievalConfiguration: { vectorSearchConfiguration: { numberOfResults: 6 } }
          },
        },
      })
    );

    // Safely read answer + citations
    const answer = resp?.output?.text ?? resp?.response?.output?.text ?? "";

    const sources = [];
    const cits = resp?.citations || [];
    for (const c of cits) {
      for (const ref of c.retrievedReferences || []) {
        sources.push({
          uri:
            ref?.location?.s3Location?.uri ||
            ref?.location?.webLocation?.url ||
            null,
          metadata: ref?.metadata || {},
        });
      }
    }

    return Response.json({ ok: true, answer, sources });
  } catch (e) {
    const status = e.status || 500;
    return new Response(JSON.stringify({ ok: false, error: e.message }), {
      status,
    });
  }
}
