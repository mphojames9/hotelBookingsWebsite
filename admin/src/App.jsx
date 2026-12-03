import React, { useCallback, useEffect, useState } from 'react';
import Navbar from './components/Navbar/Navbar';
import Sidebar from './components/Sidebar/Sidebar';
import Login from './components/Login/Login';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Dashboard from './pages/Dashboard/Dashboard';
import Bookings from './pages/Bookings/Bookings';
import Calendar from './pages/Calendar/Calendar';
import Reviews from './pages/Reviews/Reviews';
import Messages from './pages/Messages/Messages';
import Promos from './pages/Promos/Promos';
import List from './pages/List/List';
import Add from './pages/Add/Add';
import Edit from './pages/Edit/Edit';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

const toasts = (
  <ToastContainer position="top-center" autoClose={3200} limit={3} pauseOnFocusLoss={false} theme="light" />
);

const App = () => {

  const [token,setToken] = useState(localStorage.getItem("adminToken"));
  const location = useLocation();

  const logout = useCallback(()=>{
    localStorage.removeItem("adminToken");
    setToken(null);
  },[]);

  useEffect(()=>{
    window.scrollTo(0,0);
  },[location.pathname]);

  useEffect(()=>{
    window.addEventListener("admin-logout",logout);
    return ()=>window.removeEventListener("admin-logout",logout);
  },[logout]);

  if (!token) {
    return (
      <>
        {toasts}
        <Login setToken={setToken}/>
      </>
    )
  }

  return (
    <div className="shell">
      {toasts}
      <Navbar logout={logout}/>
      <div className="shell-body">
        <Sidebar/>
        <main className="shell-main">
          {/* keyed by path so every page change plays the entrance animation */}
          <div className="page" key={location.pathname}>
            <Routes location={location}>
              <Route path='/' element={<Navigate to='/dashboard' replace/>}/>
              <Route path='/dashboard' element={<Dashboard/>}/>
              <Route path='/add' element={<Add/>}/>
              <Route path='/rooms' element={<List/>}/>
              <Route path='/edit/:id' element={<Edit/>}/>
              <Route path='/bookings' element={<Bookings/>}/>
              {/* the Bookings tab stays highlighted: the sidebar matches on the /bookings prefix */}
              <Route path='/bookings/calendar' element={<Calendar/>}/>
              {/* old shop links keep working */}
              <Route path='/list' element={<Navigate to='/rooms' replace/>}/>
              <Route path='/orders' element={<Navigate to='/bookings' replace/>}/>
              <Route path='/reviews' element={<Reviews/>}/>
              <Route path='/promos' element={<Promos/>}/>
              <Route path='/messages' element={<Messages/>}/>
              <Route path='*' element={<Navigate to='/dashboard' replace/>}/>
            </Routes>
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;
