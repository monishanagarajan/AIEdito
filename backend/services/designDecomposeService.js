const path = require("path");
const fs = require("fs");
const { execFile } = require("child_process");

const PYTHON_EXECUTABLE = path.join(
    __dirname,
    "../.ocr-env/Scripts/python.exe"
);
const SCRIPT_PATH = path.join(__dirname, "../python/decompose_design.py");

/**
 * Runs intelligent design decomposition on an input image.
 * Breaks a flattened graphic design/poster into editable Canva-style layers:
 * - Base Inpainted Background
 * - Salient Graphic Cutouts (Palm trees, Badges, Stickers) with transparency
 * - Editable Textbox Layers with matching typography, font weight, color, and positions
 *
 * @param {string} inputImagePath - Absolute path to the source image file
 * @returns {Promise<Object>} Decomposed elements structure
 */
function decomposeDesign(inputImagePath) {
    return new Promise((resolve, reject) => {
        if (!fs.existsSync(inputImagePath)) {
            return reject(new Error(`Input image file not found: ${inputImagePath}`));
        }

        const tempDir = path.join(__dirname, "../python/runtime_ocr");
        fs.mkdirSync(tempDir, { recursive: true });

        const outputJsonPath = path.join(
            tempDir,
            `decomposed-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.json`
        );

        console.log(`[Design Decomposer] Processing ${inputImagePath} -> ${outputJsonPath}`);

        execFile(
            PYTHON_EXECUTABLE,
            [SCRIPT_PATH, inputImagePath, outputJsonPath],
            { maxBuffer: 1024 * 1024 * 64, timeout: 60000 },
            (error, stdout, stderr) => {
                if (error) {
                    console.error("[Design Decomposer] Python Execution Error:", error.message);
                    console.error("[Design Decomposer] stderr:", stderr);
                    return reject(new Error(`Design decomposition failed: ${stderr || error.message}`));
                }

                if (!fs.existsSync(outputJsonPath)) {
                    return reject(new Error("Decomposition output JSON file was not generated."));
                }

                try {
                    const rawData = fs.readFileSync(outputJsonPath, "utf-8");
                    const parsedData = JSON.parse(rawData);

                    // Clean up output JSON file
                    try {
                        fs.unlinkSync(outputJsonPath);
                    } catch (cleanupErr) {
                        console.warn("[Design Decomposer] Cleanup warning:", cleanupErr.message);
                    }

                    resolve(parsedData);
                } catch (parseError) {
                    reject(new Error(`Failed to parse decomposition JSON output: ${parseError.message}`));
                }
            }
        );
    });
}

module.exports = {
    decomposeDesign
};
