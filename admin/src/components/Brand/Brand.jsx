import React from 'react';
import './Brand.css';
import logo from '../../assets/logo.png';

// The PrimeStay logo image, with a small "Admin" tag next to it.
const Brand = ({ className = '', tag = 'Admin' }) => (
  <span className={`brand ${className}`.trim()}>
    <img className="brand-logo" src={logo} alt="PrimeStay" />
    {tag && <small className="brand-tag">{tag}</small>}
  </span>
);

export default Brand;
