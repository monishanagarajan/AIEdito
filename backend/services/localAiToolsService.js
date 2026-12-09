const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");

const pythonExecutable = path.join(__dirname, "../.ocr-env/Scripts/python.exe");
const localToolsScript = path.join(__dirname, "../python/local_ai_tools.py");

function runLocalAiTool(payload) {
    return new Promise((resolve, reject) => {
        const exe = fs.existsSync(pythonExecutable) ? pythonExecutable : "python";
        const proc = spawn(exe, [localToolsScript], {
            windowsHide: true
        });

        let stdout = "";
        let stderr = "";

        proc.stdout.on("data", (chunk) => {
            stdout += chunk.toString();
        });
        proc.stderr.on("data", (chunk) => {
            stderr += chunk.toString();
        });
        proc.on("error", (err) => reject(err));
        proc.on("close", (code) => {
            if (code !== 0) {
                return reject(new Error(stderr || `Local AI tool exited with code ${code}`));
            }
            try {
                const parsed = JSON.parse(stdout.trim());
                resolve(parsed);
            } catch (e) {
                reject(new Error("Invalid JSON output from local AI tool."));
            }
        });

        proc.stdin.write(JSON.stringify(payload));
        proc.stdin.end();
    });
}

async function resolveImageInputToDataUrl(imageUrl) {
    if (!imageUrl || typeof imageUrl !== "string") return "";
    if (imageUrl.startsWith("data:")) return imageUrl;

    if (imageUrl.includes("/uploads/")) {
        const rel = imageUrl.split("/uploads/")[1]?.split("?")[0];
        if (rel) {
            const localPath = path.join(__dirname, "../uploads", rel);
            if (fs.existsSync(localPath)) {
                const buf = fs.readFileSync(localPath);
                const ext = path.extname(localPath).toLowerCase() === ".jpg" ? "jpeg" : "png";
                return `data:image/${ext};base64,${buf.toString("base64")}`;
            }
        }
    }

    const res = await fetch(imageUrl);
    if (!res.ok) {
        throw new Error(`Unable to read image source (${res.status}).`);
    }
    const arrayBuf = await res.arrayBuffer();
    const mime = res.headers.get("content-type") || "image/png";
    return `data:${mime};base64,${Buffer.from(arrayBuf).toString("base64")}`;
}

module.exports = {
    runLocalAiTool,
    resolveImageInputToDataUrl
};
