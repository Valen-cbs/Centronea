import { createContext, useContext, useState } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';

const Content = createContext(null);
function TestRoute() { return useContext(Content); }

/** Usa el mismo tipo de router que producción, incluso al re-renderizar el editor. */
export function TestRouter({ children, initialEntries = ['/'], initialIndex = undefined }) {
  const [router] = useState(() => createMemoryRouter(
    [{ path: '*', element: <TestRoute /> }], { initialEntries, initialIndex },
  ));
  return <Content.Provider value={children}><RouterProvider router={router} /></Content.Provider>;
}
