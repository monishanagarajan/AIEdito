const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");

const execFileAsync = promisify(execFile);

const pythonExecutable = path.join(__dirname, "../.ocr-env/Scripts/python.exe");
const resolvedPythonExecutable = fs.existsSync(pythonExecutable)
    ? pythonExecutable
    : process.platform === "win32"
    ? "python"
    : "python3";
const inpaintScript = path.join(__dirname, "../python/inpaint_text.py");
const runtimeDirectory = path.join(__dirname, "../python/runtime_ocr");

async function inpaintImageText(inputImagePath, regions) {
    fs.mkdirSync(runtimeDirectory, { recursive: true });

    const uniqueId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const regionsJsonPath = path.join(runtimeDirectory, `${uniqueId}-regions.json`);
    const outputImagePath = path.join(runtimeDirectory, `${uniqueId}-inpainted.png`);

    fs.writeFileSync(regionsJsonPath, JSON.stringify(regions, null, 2), "utf8");

    try {
        const { stdout, stderr } = await execFileAsync(
            resolvedPythonExecutable,
            [inpaintScript, inputImagePath, regionsJsonPath, outputImagePath],
            {
                windowsHide: true,
                timeout: 60000,
                maxBuffer: 10 * 1024 * 1024
            }
        );

        if (!fs.existsSync(outputImagePath)) {
            throw new Error(`Inpaint script failed to generate output image. Stderr: ${stderr}`);
        }

        let metadata = {};
        try {
            const lastLine = stdout.trim().split("\n").pop();
            metadata = JSON.parse(lastLine);
        } catch (e) {
            metadata = { success: true };
        }

        return {
            outputPath: outputImagePath,
            metadata
        };
    } finally {
        if (fs.existsSync(regionsJsonPath)) {
            try {
                fs.unlinkSync(regionsJsonPath);
            } catch (e) {
                // Ignore cleanup warning
            }
        }
    }
}

module.exports = {
    inpaintImageText
};
