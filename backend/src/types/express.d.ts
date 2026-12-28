declare global {
  namespace Express {
    interface Request {
      id?: string;
      branchId?:string | undefined
    }
  }
}

export {};
