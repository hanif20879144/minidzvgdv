"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = void 0;
exports.initLogger = initLogger;
const main_1 = __importDefault(require("electron-log/main"));
const domain_1 = require("../shared/domain");
let initialized = false;
function sanitizeArg(arg) {
    if (arg instanceof Error) {
        return (0, domain_1.redactSensitiveText)(`${arg.name}: ${arg.message}`);
    }
    if (typeof arg === 'string') {
        return (0, domain_1.redactSensitiveText)(arg);
    }
    try {
        return (0, domain_1.redactSensitiveText)(JSON.stringify(arg));
    }
    catch {
        return '[UNSERIALIZABLE]';
    }
}
function initLogger() {
    if (initialized) {
        return;
    }
    main_1.default.transports.file.maxSize = 5 * 1024 * 1024;
    main_1.default.transports.file.level = 'info';
    main_1.default.transports.console.level = process.env.NODE_ENV === 'development' ? 'info' : 'warn';
    main_1.default.hooks.push((message) => {
        message.data = message.data.map(sanitizeArg);
        return message;
    });
    initialized = true;
}
exports.logger = {
    info(msg, ...args) {
        initLogger();
        main_1.default.info((0, domain_1.redactSensitiveText)(msg), ...args.map(sanitizeArg));
    },
    warn(msg, ...args) {
        initLogger();
        main_1.default.warn((0, domain_1.redactSensitiveText)(msg), ...args.map(sanitizeArg));
    },
    error(msg, ...args) {
        initLogger();
        main_1.default.error((0, domain_1.redactSensitiveText)(msg), ...args.map(sanitizeArg));
    },
};
//# sourceMappingURL=logger.js.map