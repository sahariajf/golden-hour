/** An error that the portal shows to the person. */
export class PortalError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const notFound = (): PortalError => new PortalError(404, "NOT_FOUND", "This doesn't exist, or you can't see it.");
