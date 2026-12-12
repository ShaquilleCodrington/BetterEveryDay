import type { Block } from "../types";
import { applyChecklistChange, reopenTask, type Task } from "../../../Data/tasks";
import type { ChecklistItem } from "../../../Components/Checklist";
import TaskCard from "../../../Components/TaskCard";
import EditTaskPopup from "../../../Components/EditTaskPopup";
import { useConfirmDelete } from "../../../Components/ConfirmDialog";
import { useState } from "react";

interface Props {
    block: Block;
    tasks: Task[];

    onEditTask: (task: Task) => void;
    onDeleteTask: (id: string) => void;
    onDeleteBlock:(blockId: string) => void;
    // 2026-12-07: true right after the block is made or converted.
    focused?: boolean;
}



export default function TaskBlock(
    { block, tasks,
      onEditTask, onDeleteTask, onDeleteBlock, focused,
     }: Props) {

    // Only render task blocks
   if (block.type !== "task") return null;

   
    const { requestDelete, confirmDialog } = useConfirmDelete();
    
     // Find the task attached to this block
     const taskId: string  = block.content.taskId;

    const matchedTask = tasks.find(
        (storedTask) => storedTask.id === taskId
    );

    // Controls whether the edit popup is open.
    // 2026-12-07: a task just made with "/task" has no title or due
    // date yet, so its editor opens straight away to set them.
    const [editingTask, setEditingTask] = useState<Task | null>(() =>
        focused && matchedTask && matchedTask.title === "" && !matchedTask.dueDate
            ? matchedTask
            : null
    );


    // Task was deleted but block still exists
    if (!matchedTask) {
        return (
            <div style={{ opacity: 0.6 }}>
                Task not found{" "}
                {/* 2026-11-29 */}
                <button type="button" onClick={() => onDeleteBlock(block.id)}>
                    Remove from Page
                </button>
            </div>
        );
    }

     const handleChecklistChange = (items: ChecklistItem[]): void =>
          {
        // 2026-12-12: same rule as the Task List. Ticking every item
        // completes the task (it stops moving forward); unticking one
        // reopens it.
        onEditTask(applyChecklistChange(matchedTask, items));
    }
    

    return (
        <>
        {confirmDialog}

        <TaskCard
            {...matchedTask}

            onChecklistChange={handleChecklistChange}
            // 2026-12-11: fill in the card's fields right on the page.
            onFieldChange={(patch) => onEditTask(
                // 2026-12-12: a done task set back to another status is
                // stamped as reopened (see pickTaskCopy).
                matchedTask.completed && patch.status && patch.status !== "Completed"
                    ? reopenTask({ ...matchedTask, ...patch }, patch.status)
                    : { ...matchedTask, ...patch, updatedAt: new Date().toISOString() }
            )}
            onEdit={() => setEditingTask(matchedTask)}
            // 2026-11-29: removes only the block. No confirm step,
            // because "+ Add Task" puts the card back. (2026-12-03: renamed)
            onRemove={() => onDeleteBlock(block.id)}
            onDelete={() =>
                requestDelete(
                    `Delete "${matchedTask.title || "this task"}"?`,
                    () => {
                        onDeleteTask(matchedTask.id);
                        onDeleteBlock(block.id);
                    }
                )
            }
        />

        {/* Edit Popup */}
        
        {editingTask && (
            <EditTaskPopup 
            task = {editingTask}
            onSave={(updatedTask) => 
                {
                    onEditTask(updatedTask);
                    setEditingTask(null);
                }}
            onClose ={() => setEditingTask(null)} />
        )}
        </>
    );
}