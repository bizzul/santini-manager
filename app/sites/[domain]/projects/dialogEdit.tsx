"use client";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import EditTaskKanban from "@/components/kanbans/editKanbanTask";
import { useParams } from "next/navigation";
import { useUiV2 } from "@/components/site-ui-version";
import { cn } from "@/lib/utils";

type Props = {
  data: any;
  isOpen: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  setData: React.Dispatch<React.SetStateAction<any>>;
};

function DialogEdit({ data, setData, isOpen = false, setOpen }: Props) {
  const params = useParams();
  const domain = params?.domain as string;
  const uiV2 = useUiV2();

  const handleClose = (_wasDeleted?: boolean) => {
    setOpen(false);
    setData(null);
  };

  return (
    <Dialog open={isOpen} onOpenChange={() => handleClose()}>
      <DialogContent
        className={cn(
          uiV2
            ? "v2-project-sheet-dialog"
            : "w-[95vw] max-w-[1040px] sm:max-w-[1040px] max-h-[90%] min-w-0 overflow-x-hidden overflow-y-auto"
        )}
      >
        <DialogHeader className={uiV2 ? "sr-only" : undefined}>
          <DialogTitle>Modifica {data?.unique_code || "progetto"}</DialogTitle>
        </DialogHeader>
        {data && (
          <EditTaskKanban
            handleClose={handleClose}
            resource={data}
            history={[]}
            open={isOpen}
            setIsLocked={() => {}}
            setOpenModal={setOpen}
            setOpen={setOpen}
            domain={domain}
            layoutV2={uiV2}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

export default DialogEdit;
