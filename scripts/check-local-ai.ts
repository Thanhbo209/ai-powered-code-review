import { strict as assert } from "node:assert";
import { localModel } from "../lib/ai/provider";
import { examples, fixture } from "../lib/review-engine/reviewers/fixtures";
import { reviewBugs } from "../lib/review-engine/reviewers/bug";

async function check() {
  const model = localModel();
  assert(model, "Start with the local AI Compose override");
  for (const { label, content, expected } of examples) {
    const { findings, summary } = await reviewBugs(
      fixture(content),
      model,
      new AbortController().signal,
    );
    console.log(label, summary);
    assert.equal(findings.length, expected);
    if (expected) {
      assert.equal(findings[0].startLine, 2);
      assert.equal(findings[0].category, "null-handling");
      assert.equal(findings[0].evidence, content);
    }
  }
}
void check();
