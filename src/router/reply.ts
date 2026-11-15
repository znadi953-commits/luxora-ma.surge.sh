/** What a free model sometimes sends instead of an answer.
 *
 * A reasoning model that is asked to answer can leak its own deliberation — "User wants to create a
 * tool named…", "We need to call the tool…", "The code currently console.log but maybe need to
 * return". Shown to the user that reads as a broken product: they asked a question and got the
 * model thinking out loud. Every path that shows model text to a person runs it through here first,
 * and asks again (on another model) when it fails. Pure string work: no state, no network.
 */
export function looksLikeThinking(text: string): boolean {
  const stub = (text ?? "").trim();
  if (!stub) return false;
  const head = stub.slice(0, 400);
  return (
    /^(let me|let'?s|okay|alright|first,? i|so,? (we|the)|the user|user says|user asks|user wants|the question|the task|user\b|they\b|the model\b)\b/i.test(stub.slice(0, 60)) ||
    /\b(must|should|needs? to)\s+(call|use|invoke|run|pick)\b/i.test(stub.slice(0, 200)) ||
    /\b(the user|they|the question|the task)\b[\s\S]{0,120}\b(wants?|needs?|asks?|asked|is asking|is about|says)\b/i.test(head) ||
    /\b(we|i)\s+(need|should|must|will|have)\s+to\s+[a-z]/i.test(head) ||
    /\b(we|i)\s+(will|should|must|need to)\s+(search|look|check|find|answer|respond|verify|compute|call|use)\b/i.test(head) ||
    (stub.length < 900 && /\b(we|i)\b[\s\S]{0,40}\b(need|should|must)\b[\s\S]{0,40}\b(to|return|modify|fix|rewrite|adjust|call|use)\b/i.test(stub.slice(0, 240))) ||
    /^(the code|the tool|the function|this code)\b/i.test(stub.slice(0, 40))
  );
}

/** A reply that is a code fence, a JSON call, or a monologue is not an answer to a person. */
export function looksLikeNonAnswer(text: string): boolean {
  const stub = (text ?? "").trim();
  if (!stub) return true;
  /* a cut-off tool returns the word "Stopped": that is not an answer to anything */
  if (/^stopped\.?$/i.test(stub) || /^(done|ok|okay)\.?$/i.test(stub)) return true;
  return /```/.test(stub) || /^\s*\{\s*"/.test(stub) || /"args"\s*:/.test(stub) || looksLikeThinking(stub);
}
