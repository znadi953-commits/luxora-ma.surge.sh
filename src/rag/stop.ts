/* The function words the retriever drops before it counts anything — French, English, and the Arabic
 * script and Latin-letter words a Moroccan question is built out of.
 *
 * This file is a RECOGNISER and nothing else: it is how the search understands a question typed in
 * Darija without ever printing Darija anywhere. It ships no text a visitor reads. The site's own gate
 * (scripts/audit/audit_t164_darija.py) names it explicitly for that reason, the same way it names the
 * speech dictionary — and it caught the first version of this list when it lived inside the pipeline,
 * which is exactly what that gate is for. */

export const STOP_WORDS = new Set(
  `the a an and or of to in on for with from is are was were be been it this that these those as at by
   le la les des du un une et ou de en pour avec sur dans est sont ce cette ces il elle ils elles
   que qui quoi dont au aux son sa ses leur leurs plus pas ne se on nous vous je tu
   dyal dial fi mn men 3la li ma had hadi hada wa bach ana nta hna kayn wach chno kifach`.split(/\s+/),
);
