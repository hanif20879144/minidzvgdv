"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRealTdClient = void 0;
exports.resolveTdjsonPath = resolveTdjsonPath;
exports.configureTdlib = configureTdlib;
exports.getLoadedTdlibVersion = getLoadedTdlibVersion;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const prebuilt_tdlib_1 = require("prebuilt-tdlib");
const tdl = __importStar(require("tdl"));
let configuredInfo = null;
/**
 * Resolves the native TDLib shared library path, handling Electron asar packaging
 * where native binaries (.dll, .so, .dylib) live under app.asar.unpacked.
 */
function resolveTdjsonPath(rawPath, isPackaged) {
    const normalized = node_path_1.default.normalize(rawPath);
    if (!isPackaged) {
        return normalized;
    }
    const asarSegment = `${node_path_1.default.sep}app.asar${node_path_1.default.sep}`;
    if (normalized.includes(asarSegment)) {
        return normalized.replace(asarSegment, `${node_path_1.default.sep}app.asar.unpacked${node_path_1.default.sep}`);
    }
    return normalized;
}
function configureTdlib(isPackaged, verbosityLevel = 1) {
    if (configuredInfo) {
        return configuredInfo;
    }
    const rawPath = (0, prebuilt_tdlib_1.getTdjson)();
    const tdjsonPath = resolveTdjsonPath(rawPath, isPackaged);
    if (!node_fs_1.default.existsSync(tdjsonPath)) {
        throw new Error(`TDLib native library was not found at "${tdjsonPath}". Ensure prebuilt-tdlib binaries are unpacked properly.`);
    }
    const info = (0, prebuilt_tdlib_1.getTdlibInfo)();
    tdl.configure({ tdjson: tdjsonPath, verbosityLevel });
    configuredInfo = {
        tdjsonPath,
        version: info.version,
        commit: info.commit,
    };
    return configuredInfo;
}
const createRealTdClient = () => {
    const client = tdl.createBareClient();
    return client;
};
exports.createRealTdClient = createRealTdClient;
function getLoadedTdlibVersion() {
    if (configuredInfo) {
        return configuredInfo.version;
    }
    return (0, prebuilt_tdlib_1.getTdlibInfo)().version;
}
//# sourceMappingURL=loader.js.map