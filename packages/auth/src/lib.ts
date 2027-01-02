export class CustomError extends Error {
    public success: boolean;
    constructor(public statusCode: number, message: string, public data: Record<string, string> | null = null) {
      super(message);
      this.success = false;
      this.name = "CustomError";
      Error.captureStackTrace(this, this.constructor);
    }
}

export class ApiResponse {
    public success: boolean;
    constructor(
      public statusCode: number,
      public message: string,
      public data: any
    ) {
      this.success = statusCode < 400;
    }
  }