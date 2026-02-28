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

/** Injected script that provides acquireVsCodeApi shim and SSE bridge */
const BROWSER_SHIM_SCRIPT = `
<script>
(function() {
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

export class PixelAgentServer {
	private server: http.Server | null = null;
	private clients: SSEClient[] = [];
	private nextClientId = 1;
	private port = 0;
	private distPath = '';
	private messageHandler: ((message: Record<string, unknown>) => void) | null = null;
	private connectHandler: (() => void) | null = null;

	/** Register a handler for messages received from browser clients */
	onMessage(handler: (message: Record<string, unknown>) => void): void {
		this.messageHandler = handler;
	}

	/** Register a handler called when a new SSE client connects (for state replay) */
	onClientConnect(handler: () => void): void {
		this.connectHandler = handler;
	}

	/** Start the server. Returns the URL. */
	start(port: number, distPath: string): string {
		if (this.server) {
			this.stop();
		}

		this.port = port;
		this.distPath = distPath;

		this.server = http.createServer((req, res) => {
			this.handleRequest(req, res);
		});

		this.server.listen(port, '0.0.0.0', () => {
			console.log(`[Pixel Agents Server] Listening on http://0.0.0.0:${port}`);
		});

		this.server.on('error', (err: NodeJS.ErrnoException) => {
			if (err.code === 'EADDRINUSE') {
				console.error(`[Pixel Agents Server] Port ${port} is already in use`);
			} else {
				console.error(`[Pixel Agents Server] Error:`, err);
			}
		});

		return `http://localhost:${port}`;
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
		// Map root to index.html
		let filePath = url === '/' ? '/index.html' : url;

		// Remove query string
		filePath = filePath.split('?')[0];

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
			// Inject shim before </head>
			html = html.replace('</head>', BROWSER_SHIM_SCRIPT + '</head>');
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
