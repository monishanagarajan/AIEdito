const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");

const PYTHON_EXECUTABLE = path.join(__dirname, "../.ocr-env/Scripts/python.exe");
const SCRIPT_PATH = path.join(__dirname, "../python/design_intelligence.py");

function analyzeDesignIntelligence(inputImagePath) {
    return new Promise((resolve, reject) => {
        if (!fs.existsSync(inputImagePath)) {
            return reject(new Error(`Input image file not found: ${inputImagePath}`));
        }

        const tempDir = path.join(__dirname, "../python/runtime_ocr");
        fs.mkdirSync(tempDir, { recursive: true });

        const outputJsonPath = path.join(
            tempDir,
            `design-map-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.json`
        );

        const exe = fs.existsSync(PYTHON_EXECUTABLE) ? PYTHON_EXECUTABLE : "python";
        execFile(
            exe,
            [SCRIPT_PATH, inputImagePath, outputJsonPath],
            { windowsHide: true, maxBuffer: 1024 * 1024 * 32, timeout: 60000 },
            (error, stdout, stderr) => {
                if (error) {
                    return reject(new Error(`Design Intelligence analysis failed: ${stderr || error.message}`));
                }
                if (!fs.existsSync(outputJsonPath)) {
                    return reject(new Error("Design Intelligence output JSON was not generated."));
                }
                try {
                    const parsed = JSON.parse(fs.readFileSync(outputJsonPath, "utf8"));
                    try {
                        fs.unlinkSync(outputJsonPath);
                    } catch (_) {}
                    resolve(parsed);
                } catch (parseErr) {
                    reject(new Error(`Failed to parse Design Intelligence JSON: ${parseErr.message}`));
                }
            }
        );
    });
}

module.exports = {
    analyzeDesignIntelligence
};
