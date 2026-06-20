declare global {
    namespace Express {
        interface Request {
            adminPermission?: string | undefined;
        }
    }
}

declare module 'express' {
    interface Request {
        adminPermission?: string | undefined;
    }
}

export { }