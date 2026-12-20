import React, { useRef, useState } from "react";
import { UploadCloud, Image as ImageIcon, Trash2, Plus } from "lucide-react";

export default function UploadsPanel({ uploadedAssets, onUploadFile, onInsertAsset, onDeleteAsset }) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
      e.target.value = "";
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      onUploadFile(file);
    }
  };

  return (
    <div className="panel-container">
      <div className="panel-header">
        <div className="panel-title-row">
          <UploadCloud size={18} className="panel-icon" />
          <h3>Uploaded Assets</h3>
        </div>
        <p className="panel-description">
          Upload images, photos, and logos from your device to place on the canvas.
        </p>
      </div>

      <div
        className={`upload-dropzone ${isDragging ? "dragging" : ""}`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png, image/jpeg, image/jpg, image/webp, image/svg+xml"
          style={{ display: "none" }}
          onClick={(e) => e.stopPropagation()}
          onChange={handleFileChange}
        />
        <div className="dropzone-icon">
          <UploadCloud size={28} />
        </div>
        <span className="dropzone-text">Upload Image</span>
        <span className="dropzone-subtext">Click or drag & drop files here</span>
      </div>

      <div className="panel-section-divider">
        <span>Media Gallery ({uploadedAssets.length})</span>
      </div>

      {uploadedAssets[0]?.size!=null && <div style={{overflowWrap:"anywhere",marginBottom:12}}>
        {uploadedAssets[0].name}
        <strong style={{display:"block",fontSize:18,color:"#4338ca"}}>{uploadedAssets[0].size>=1048576
          ? (uploadedAssets[0].size/1048576).toFixed(2)+" MB"
          : (uploadedAssets[0].size/1024).toFixed(1)+" KB"}</strong>
      </div>}
      {uploadedAssets.length === 0 ? (
        <div className="empty-assets-state">
          <ImageIcon size={32} className="empty-icon" />
          <p>No images uploaded yet.</p>
          <small>Upload PNG, JPG, or SVG assets to use in your designs.</small>
        </div>
      ) : (
        <div className="uploaded-assets-grid">
          {uploadedAssets.map((asset, idx) => (
            <div key={asset.id || idx} className="asset-card">
              <img
                src={asset.url}
                alt={asset.name || "Uploaded"}
                className="asset-thumb"
                onClick={() => onInsertAsset(asset.url)}
                title="Click to add to canvas"
              />
              <button
                type="button"
                className="asset-delete-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteAsset(asset.id || idx);
                }}
                title="Delete asset"
              >
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="panel-tip-box">
        <strong>💡 Edit Text Inside Any Image:</strong>
        <p>
          Insert any photo or graphic with text, then click{" "}
          <strong>"Scan Image"</strong> in the <strong>Smart Text</strong> tab to edit baked-in text directly!
        </p>
      </div>
    </div>
  );
}
