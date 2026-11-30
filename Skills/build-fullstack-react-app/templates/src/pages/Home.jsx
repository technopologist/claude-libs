import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DOMAIN } from '../config/domain';
import { getCategories, getResources } from '../services/api';
import ResourceCard from '../components/ResourceCard';
import Spinner from '../components/Spinner';

export default function Home() {
  // Filters live in the URL, so results are shareable and survive reloads.
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const category = params.get('category') ?? '';

  const [categories, setCategories] = useState([]);
  const [resources, setResources] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getCategories().then(setCategories).catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setResources(null);
    setError('');
    getResources({ search, category })
      .then((list) => !cancelled && setResources(list))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [search, category]);

  const update = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next);
  };

  return (
    <>
      {!search && !category && (
        <section className="hero">
          <div>
            <h1>{DOMAIN.appName}</h1>
            <p>{DOMAIN.tagline}</p>
          </div>
          <span className="hero-emoji" aria-hidden="true">{DOMAIN.emoji}</span>
        </section>
      )}

      <div className="toolbar">
        <div className="chips" role="group" aria-label="Categories">
          <button className={`chip ${!category ? 'active' : ''}`} onClick={() => update('category', '')}>All</button>
          {categories.map((c) => (
            <button key={c} className={`chip ${category === c ? 'active' : ''}`} onClick={() => update('category', c)}>
              {c}
            </button>
          ))}
        </div>
      </div>

      {search && (
        <p className="muted">
          Results for “{search}” ·{' '}
          <button className="link-btn" onClick={() => update('q', '')}>clear search</button>
        </p>
      )}

      {error ? (
        <p className="error banner">{error}</p>
      ) : resources === null ? (
        <Spinner />
      ) : resources.length === 0 ? (
        <div className="empty">
          <p className="empty-emoji">🔎</p>
          <h2>No {DOMAIN.resource.plural} found</h2>
          <p className="muted">Try a different search or category.</p>
          <button className="btn" onClick={() => setParams({})}>Clear filters</button>
        </div>
      ) : (
        <div className="grid">
          {resources.map((r) => <ResourceCard key={r.id} resource={r} />)}
        </div>
      )}
    </>
  );
}
