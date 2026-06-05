import React from 'react';
import { Switch, Route, NavLink } from 'react-router-dom';
import ViewerPage from './pages/ViewerPage';
import EditorPage from './pages/EditorPage';

export default function App() {
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">◆</span>
          <span className="brand-name">LocalClarity</span>
          <span className="brand-sub">i18n</span>
        </div>
        <nav className="nav">
          <NavLink exact to="/" className="navlink" activeClassName="active">Content</NavLink>
          <NavLink to="/editor" className="navlink" activeClassName="active">Editor</NavLink>
        </nav>
      </header>
      <main className="main">
        <Switch>
          <Route exact path="/" component={ViewerPage} />
          <Route path="/editor" component={EditorPage} />
        </Switch>
      </main>
    </div>
  );
}
