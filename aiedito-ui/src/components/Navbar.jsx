import { Link } from "react-router-dom";

function Navbar() {
  return (
    <nav className="navbar">

      {/* Logo */}
      <Link to="/" className="logo">
        AI<span>Edito</span>
      </Link>

      {/* Navigation Links */}
      <div className="nav-links">
        <a href="#features">Features</a>
        <a href="#how-it-works">How It Works</a>
        <a href="#pricing">Pricing</a>
      </div>

      {/* Buttons */}
      <div className="nav-actions">

        <Link to="/login" className="login-btn">
          Login
        </Link>

        <Link to="/signup" className="signup-btn">
          Get Started
        </Link>

      </div>

    </nav>
  );
}

export default Navbar;