import { createContext, useContext, type ReactNode } from "react";
import { createPortal } from "react-dom";
export const TopBarOutlet = createContext<HTMLDivElement | null>(null);
export function PageHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  const outlet = useContext(TopBarOutlet);
  return (
    <header className="page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && outlet && createPortal(action, outlet)}
    </header>
  );
}
