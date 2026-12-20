export class AppError extends Error {
  constructor(
    message: string,
    public status: number = 400,
    public code: string = "bad_request",
  ) {
    super(message);
  }
}
export const notFound = (what: string) => new AppError(`${what} not found`, 404, "not_found");
export const forbidden = (msg = "forbidden") => new AppError(msg, 403, "forbidden");
