import React from 'react';
import './ViewSwitch.css';
import { NavLink } from 'react-router-dom';
import { CalendarIcon, ReceiptIcon } from '../Icons';

// List | Calendar switch shown in the header of both Bookings pages
const ViewSwitch = () => (
  <nav className='view-switch' aria-label='Bookings view'>
    <NavLink to='/bookings' end>
      <ReceiptIcon size={17} />
      List
    </NavLink>
    <NavLink to='/bookings/calendar'>
      <CalendarIcon size={17} />
      Calendar
    </NavLink>
  </nav>
);

export default ViewSwitch;
