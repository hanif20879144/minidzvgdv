"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.extractTdError = extractTdError;
function extractTdError(err) {
    if (typeof err === 'object' && err !== null) {
        const record = err;
        const code = typeof record.code === 'number' ? record.code : undefined;
        const message = typeof record.message === 'string' ? record.message : String(err);
        return { code, message };
    }
    return { code: undefined, message: String(err) };
}
//# sourceMappingURL=tdlib-interface.js.map