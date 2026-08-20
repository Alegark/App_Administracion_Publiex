import { CustomerFormModal } from "./CustomerFormModal";

interface CustomerQuickCreateProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export function CustomerQuickCreate({ open, onClose, onCreated }: CustomerQuickCreateProps) {
  return (
    <CustomerFormModal mode="create" open={open} onClose={onClose} onSaved={() => onCreated()} />
  );
}
