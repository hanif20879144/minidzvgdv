"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TGFILE_SCHEME = void 0;
exports.buildTgFileUrl = buildTgFileUrl;
exports.registerTgFileScheme = registerTgFileScheme;
exports.mountTgFileProtocolHandler = mountTgFileProtocolHandler;
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const electron_1 = require("electron");
exports.TGFILE_SCHEME = 'tgfile';
const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
function mimeTypeForExtension(ext) {
    switch (ext) {
        case '.png':
            return 'image/png';
        case '.webp':
            return 'image/webp';
        case '.gif':
            return 'image/gif';
        default:
            return 'image/jpeg';
    }
}
function buildTgFileUrl(accountsRootDir, localPath) {
    if (!localPath || localPath.trim().length === 0) {
        return null;
    }
    const resolvedRoot = node_path_1.default.resolve(accountsRootDir);
    const resolvedFile = node_path_1.default.resolve(localPath);
    if (!resolvedFile.startsWith(resolvedRoot + node_path_1.default.sep)) {
        return null;
    }
    const ext = node_path_1.default.extname(resolvedFile).toLowerCase();
    if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
        return null;
    }
    const encoded = Buffer.from(resolvedFile, 'utf8').toString('base64url');
    return `${exports.TGFILE_SCHEME}://media/${encoded}`;
}
function registerTgFileScheme() {
    electron_1.protocol.registerSchemesAsPrivileged([
        {
            scheme: exports.TGFILE_SCHEME,
            privileges: {
                standard: true,
                secure: true,
                supportFetchAPI: false,
                bypassCSP: false,
            },
        },
    ]);
}
function mountTgFileProtocolHandler(accountsRootDir) {
    const resolvedRoot = node_path_1.default.resolve(accountsRootDir);
    const rootPrefix = resolvedRoot + node_path_1.default.sep;
    electron_1.protocol.handle(exports.TGFILE_SCHEME, async (request) => {
        try {
            const url = new URL(request.url);
            if (url.hostname !== 'media') {
                return new Response('Forbidden', { status: 403 });
            }
            const token = url.pathname.replace(/^\/+/, '');
            if (!token || !/^[A-Za-z0-9_-]+$/.test(token)) {
                return new Response('Bad Request', { status: 400 });
            }
            const decodedPath = Buffer.from(token, 'base64url').toString('utf8');
            const resolvedFile = node_path_1.default.resolve(decodedPath);
            if (!resolvedFile.startsWith(rootPrefix)) {
                return new Response('Forbidden', { status: 403 });
            }
            const ext = node_path_1.default.extname(resolvedFile).toLowerCase();
            if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
                return new Response('Unsupported Media Type', { status: 415 });
            }
            if (!node_fs_1.default.existsSync(resolvedFile)) {
                return new Response('Not Found', { status: 404 });
            }
            const realFile = node_fs_1.default.realpathSync(resolvedFile);
            if (!realFile.startsWith(rootPrefix)) {
                return new Response('Forbidden', { status: 403 });
            }
            const bytes = node_fs_1.default.readFileSync(realFile);
            return new Response(bytes, {
                status: 200,
                headers: {
                    'Content-Type': mimeTypeForExtension(ext),
                    'Cache-Control': 'private, max-age=3600',
                    'X-Content-Type-Options': 'nosniff',
                },
            });
        }
        catch {
            return new Response('Bad Request', { status: 400 });
        }
    });
}
//# sourceMappingURL=protocol.js.map