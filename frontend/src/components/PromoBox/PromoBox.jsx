import React, { useContext, useState } from 'react';
import './PromoBox.css';
import { StoreContext } from '../../context/StoreContext';
import { formatPrice } from '../../utils/format';
import { CheckIcon, TagIcon } from '../Icons';

// "Have a promo code?" box for the booking summary. The server checks the code; nothing here sets a price.
const PromoBox = () => {
  const { promo, promoMessage, promoBusy, applyPromo, clearPromo, getDiscount } = useContext(StoreContext);
  const [code, setCode] = useState('');
  const discount = getDiscount();

  // not a <form>: this box also sits inside the checkout form, and forms cannot be nested
  const submit = async () => {
    if (!code.trim() || promoBusy) return;
    if (await applyPromo(code)) setCode('');
  };
  const onKeyDown = (event) => {
    if (event.key === 'Enter') { event.preventDefault(); submit(); }
  };

  if (promo && discount > 0) {
    return (
      <div className="promo is-applied" role="status">
        <span className="promo-ico"><CheckIcon aria-hidden="true" /></span>
        <div className="promo-text">
          <strong>{promo.code}</strong>
          <small>{promo.label}</small>
        </div>
        <b className="promo-save">&minus;{formatPrice(discount)}</b>
        <button type="button" className="promo-remove" onClick={clearPromo} aria-label={`Remove promo code ${promo.code}`}>Remove</button>
      </div>
    );
  }

  return (
    <div className="promo">
      <div className="promo-form" role="group" aria-label="Promo code">
        <label htmlFor="promo-code"><TagIcon aria-hidden="true" />Promo code</label>
        <div className="promo-row">
          <input
            id="promo-code"
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            onKeyDown={onKeyDown}
            placeholder="Enter code"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck="false"
            maxLength={20}
          />
          <button type="button" onClick={submit} disabled={promoBusy || !code.trim()}>{promoBusy ? 'Checking…' : 'Apply'}</button>
        </div>
      </div>
      {promoMessage && <p className="promo-msg" role="alert">{promoMessage}</p>}
    </div>
  );
};

export default PromoBox;
