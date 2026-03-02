import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';

const MIME_TYPES: Record<string, string> = {
	'.html': 'text/html',
	'.js': 'application/javascript',
	'.css': 'text/css',
	'.json': 'application/json',
	'.png': 'image/png',
	'.jpg': 'image/jpeg',
	'.svg': 'image/svg+xml',
	'.woff': 'font/woff',
	'.woff2': 'font/woff2',
	'.ttf': 'font/ttf',
};

/** SSE client connection */
interface SSEClient {
	res: http.ServerResponse;
	id: number;
}

/** Generate the browser shim script with dynamic port injection */
function getBrowserShimScript(port: number): string {
	return `
<script>
(function() {
  window.__PIXEL_AGENTS_BROWSER__ = true;
  window.__PIXEL_AGENTS_PORT__ = ${port};
  window.__PIXEL_AGENTS_EMBED__ = new URLSearchParams(window.location.search).has('embed');
  // Shim acquireVsCodeApi for browser mode — postMessage routes through HTTP server
  window.acquireVsCodeApi = function() {
    return {
      postMessage: function(msg) {
        fetch('/api/message', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(msg)
        }).catch(function() {});
      }
    };
  };
  // Connect to SSE endpoint for live updates
  var es = new EventSource('/api/events');
  es.onmessage = function(event) {
    try {
      var msg = JSON.parse(event.data);
      window.postMessage(msg, '*');
    } catch(e) {}
  };
  es.onerror = function() {
    console.log('[Pixel Agents Browser] SSE connection lost, will retry...');
  };
})();
</script>
`;
}

export class PixelAgentServer {
	private server: http.Server | null = null;
	private clients: SSEClient[] = [];
	private nextClientId = 1;
	private port = 0;
	private distPath = '';
	private messageHandler: ((message: Record<string, unknown>) => void) | null = null;
	private connectHandler: (() => void) | null = null;
	private sessionsProvider: (() => unknown[]) | null = null;

	/** Register a handler for messages received from browser clients */
	onMessage(handler: (message: Record<string, unknown>) => void): void {
		this.messageHandler = handler;
	}

	/** Register a handler called when a new SSE client connects (for state replay) */
	onClientConnect(handler: () => void): void {
		this.connectHandler = handler;
	}

	/** Register a provider for the /api/sessions endpoint */
	onSessionsRequest(provider: () => unknown[]): void {
		this.sessionsProvider = provider;
	}

	/** Try to listen on a specific port. Resolves on success, rejects on error. */
	private tryListen(port: number): Promise<void> {
		return new Promise((resolve, reject) => {
			const srv = http.createServer((req, res) => {
				this.handleRequest(req, res);
			});
			srv.once('error', (err: NodeJS.ErrnoException) => {
				srv.close();
				reject(err);
			});
			srv.listen(port, '0.0.0.0', () => {
				this.server = srv;
				resolve();
			});
		});
	}

	/** Start the server with port scanning. Returns { port, url }. */
	async startWithPortScan(startPort: number, maxPort: number, distPath: string): Promise<{ port: number; url: string }> {
		if (this.server) {
			this.stop();
		}

		this.distPath = distPath;

		for (let port = startPort; port <= maxPort; port++) {
			try {
				await this.tryListen(port);
				this.port = port;
				console.log(`[Pixel Agents Server] Listening on http://0.0.0.0:${port}`);
				return { port, url: `http://localhost:${port}` };
			} catch (err: unknown) {
				const code = (err as NodeJS.ErrnoException).code;
				if (code === 'EADDRINUSE' && port < maxPort) {
					continue; // Try next port
				}
				throw err;
			}
		}

		throw new Error(`[Pixel Agents Server] No available port in range ${startPort}–${maxPort}`);
	}

	/** Stop the server and close all SSE connections */
	stop(): void {
		// Close all SSE clients
		for (const client of this.clients) {
			client.res.end();
		}
		this.clients = [];

		if (this.server) {
			this.server.close();
			this.server = null;
		}
		this.messageHandler = null;
		this.connectHandler = null;
		this.sessionsProvider = null;
		console.log('[Pixel Agents Server] Stopped');
	}

	/** Broadcast a message to all SSE clients */
	broadcast(message: object): void {
		const data = JSON.stringify(message);
		const deadClients: number[] = [];

		for (const client of this.clients) {
			try {
				client.res.write(`data: ${data}\n\n`);
			} catch {
				deadClients.push(client.id);
			}
		}

		// Remove dead clients
		if (deadClients.length > 0) {
			this.clients = this.clients.filter(c => !deadClients.includes(c.id));
		}
	}

	/** Get the server URL if running, null otherwise */
	getUrl(): string | null {
		if (!this.server) return null;
		return `http://localhost:${this.port}`;
	}

	private handleRequest(req: http.IncomingMessage, res: http.ServerResponse): void {
		const url = req.url || '/';

		// CORS headers for local development
		res.setHeader('Access-Control-Allow-Origin', '*');
		res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
		res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

		// Handle CORS preflight
		if (req.method === 'OPTIONS') {
			res.writeHead(204);
			res.end();
			return;
		}

		// SSE endpoint
		if (url === '/api/events') {
			this.handleSSE(res);
			return;
		}

		// Sessions endpoint — returns all registered server sessions
		if (url === '/api/sessions') {
			const sessions = this.sessionsProvider ? this.sessionsProvider() : [];
			res.writeHead(200, { 'Content-Type': 'application/json' });
			res.end(JSON.stringify(sessions));
			return;
		}

		// Message endpoint (browser → extension)
		if (url === '/api/message' && req.method === 'POST') {
			this.handleMessage(req, res);
			return;
		}

		// Static file serving
		this.serveStatic(url, res);
	}

	private handleMessage(req: http.IncomingMessage, res: http.ServerResponse): void {
		let body = '';
		req.on('data', (chunk: Buffer) => {
			body += chunk.toString();
		});
		req.on('end', () => {
			try {
				const message = JSON.parse(body) as Record<string, unknown>;
				if (this.messageHandler) {
					this.messageHandler(message);
				}
				res.writeHead(200, { 'Content-Type': 'application/json' });
				res.end('{"ok":true}');
			} catch {
				res.writeHead(400, { 'Content-Type': 'application/json' });
				res.end('{"error":"Invalid JSON"}');
			}
		});
	}

	private handleSSE(res: http.ServerResponse): void {
		res.writeHead(200, {
			'Content-Type': 'text/event-stream',
			'Cache-Control': 'no-cache',
			'Connection': 'keep-alive',
		});

		const clientId = this.nextClientId++;
		const client: SSEClient = { res, id: clientId };
		this.clients.push(client);

		console.log(`[Pixel Agents Server] SSE client ${clientId} connected (total: ${this.clients.length})`);

		// Notify provider to replay state for the new client
		if (this.connectHandler) {
			this.connectHandler();
		}

		// Send heartbeat to keep connection alive
		const heartbeat = setInterval(() => {
			try {
				res.write(': heartbeat\n\n');
			} catch {
				clearInterval(heartbeat);
			}
		}, 30000);

		res.on('close', () => {
			clearInterval(heartbeat);
			this.clients = this.clients.filter(c => c.id !== clientId);
			console.log(`[Pixel Agents Server] SSE client ${clientId} disconnected (total: ${this.clients.length})`);
		});
	}

	private serveStatic(url: string, res: http.ServerResponse): void {
		// Remove query string first, then map root to index.html
		let filePath = url.split('?')[0];
		const isViewAll = filePath === '/view-all';
		if (filePath === '/' || isViewAll) filePath = '/index.html';

		// Resolve to dist/webview/ directory
		const fullPath = path.join(this.distPath, 'webview', filePath);

		// Security: prevent directory traversal
		if (!fullPath.startsWith(path.join(this.distPath, 'webview'))) {
			// Try assets directory
			const assetsPath = path.join(this.distPath, filePath);
			if (assetsPath.startsWith(this.distPath) && fs.existsSync(assetsPath)) {
				this.sendFile(assetsPath, res);
				return;
			}
			res.writeHead(403);
			res.end('Forbidden');
			return;
		}

		if (!fs.existsSync(fullPath)) {
			// Try from dist root (for assets/)
			const rootPath = path.join(this.distPath, filePath);
			if (rootPath.startsWith(this.distPath) && fs.existsSync(rootPath)) {
				this.sendFile(rootPath, res);
				return;
			}
			res.writeHead(404);
			res.end('Not Found');
			return;
		}

		// For index.html, inject the browser shim script
		if (filePath === '/index.html') {
			let html = fs.readFileSync(fullPath, 'utf-8');
			let shim = getBrowserShimScript(this.port);
			if (isViewAll) {
				shim = shim.replace('window.__PIXEL_AGENTS_BROWSER__ = true;', 'window.__PIXEL_AGENTS_BROWSER__ = true;\n  window.__PIXEL_AGENTS_VIEW_ALL__ = true;');
			}
			html = html.replace('</head>', shim + '</head>');
			res.writeHead(200, { 'Content-Type': 'text/html' });
			res.end(html);
			return;
		}

		this.sendFile(fullPath, res);
	}

	private sendFile(filePath: string, res: http.ServerResponse): void {
		const ext = path.extname(filePath).toLowerCase();
		const contentType = MIME_TYPES[ext] || 'application/octet-stream';

		try {
			const data = fs.readFileSync(filePath);
			res.writeHead(200, { 'Content-Type': contentType });
			res.end(data);
		} catch {
			res.writeHead(500);
			res.end('Internal Server Error');
		}
	}
}
