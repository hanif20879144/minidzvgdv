import fs from 'node:fs';
import path from 'node:path';
import { protocol } from 'electron';

export const TGFILE_SCHEME = 'tgfile';

const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

function mimeTypeForExtension(ext: string): string {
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

export function buildTgFileUrl(accountsRootDir: string, localPath: string | null): string | null {
  if (!localPath || localPath.trim().length === 0) {
    return null;
  }
  const resolvedRoot = path.resolve(accountsRootDir);
  const resolvedFile = path.resolve(localPath);
  if (!resolvedFile.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  const ext = path.extname(resolvedFile).toLowerCase();
  if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
    return null;
  }
  const encoded = Buffer.from(resolvedFile, 'utf8').toString('base64url');
  return `${TGFILE_SCHEME}://media/${encoded}`;
}

export function registerTgFileScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: TGFILE_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: false,
        bypassCSP: false,
      },
    },
  ]);
}

export function mountTgFileProtocolHandler(accountsRootDir: string): void {
  const resolvedRoot = path.resolve(accountsRootDir);
  const rootPrefix = resolvedRoot + path.sep;

  protocol.handle(TGFILE_SCHEME, async (request) => {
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
      const resolvedFile = path.resolve(decodedPath);
      if (!resolvedFile.startsWith(rootPrefix)) {
        return new Response('Forbidden', { status: 403 });
      }

      const ext = path.extname(resolvedFile).toLowerCase();
      if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
        return new Response('Unsupported Media Type', { status: 415 });
      }

      if (!fs.existsSync(resolvedFile)) {
        return new Response('Not Found', { status: 404 });
      }

      const realFile = fs.realpathSync(resolvedFile);
      if (!realFile.startsWith(rootPrefix)) {
        return new Response('Forbidden', { status: 403 });
      }

      const bytes = fs.readFileSync(realFile);
      return new Response(bytes, {
        status: 200,
        headers: {
          'Content-Type': mimeTypeForExtension(ext),
          'Cache-Control': 'private, max-age=3600',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch {
      return new Response('Bad Request', { status: 400 });
    }
  });
}
