// Tell TypeScript that every Express request can carry the logged-in user's id.
// It is set by the auth middleware after the access token is verified.
declare global {
  namespace Express {
    interface Request {
      id?: string;
    }
  }
}

export {};
