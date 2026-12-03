import React, { useContext, useEffect } from 'react';
import './Verify.css';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { StoreContext } from '../../context/StoreContext';
import axios from 'axios';

// Stripe sends the customer back here after checkout.
// The server asks Stripe whether the booking was really paid.
const Verify = () => {

  const [searchParams] = useSearchParams();
  const bookingId = searchParams.get("bookingId");
  const {url,token,ready,setCartItems,authConfig,clearPromo} = useContext(StoreContext);
  const navigate = useNavigate();

  useEffect(()=>{
    if (!ready) return;
    if (!token || !bookingId) {
      navigate('/');
      return;
    }
    const verifyPayment = async () => {
      try {
        const response = await axios.post(url+"/api/booking/verify",{bookingId},authConfig());
        if (response.data.success) {
          setCartItems({});
          clearPromo();
          navigate('/myorders');
        } else {
          navigate('/cart');
        }
      } catch (error) {
        navigate('/cart');
      }
    }
    verifyPayment();
  },[ready])

  return (
    <div className='verify' role="status">
      <div className="spinner"></div>
      <p>Confirming your booking…</p>
    </div>
  );
}

export default Verify;
