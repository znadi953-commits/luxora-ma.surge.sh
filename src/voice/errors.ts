/** A failure worth showing as is, with the HTTP status to answer with. */
export class VoiceError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
