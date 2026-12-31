import express from 'express';
import { requireAuth } from '../../middleware/jwt';
import { requirePermission } from '../../middleware/requirePermission';
import { branchScope } from '../../middleware/branchScope';
import { addComment, createTask, deleteTask, getTask, getTasks, myTasks, updateTask } from './task.controller';

const route=express.Router()

route.get('/mine',requireAuth,branchScope,requirePermission('branches.management','tasks.view.own','tasks.view.all','tasks.create','tasks.edit.own','tasks.edit.all','tasks.delete','tasks.assign'),myTasks)
route.get('/detail/:taskId',requireAuth,branchScope,requirePermission('branches.management','tasks.view.own','tasks.view.all','tasks.create','tasks.edit.own','tasks.edit.all','tasks.delete','tasks.assign'),getTask)
route.post('/:taskId/comments',requireAuth,branchScope,requirePermission('branches.management','tasks.view.own','tasks.view.all','tasks.create','tasks.edit.own','tasks.edit.all','tasks.delete','tasks.assign'),addComment)
route.post('/create/:projectId',requireAuth,branchScope,requirePermission('branches.management','tasks.create'),createTask)
route.get('/:projectId',requireAuth,branchScope,requirePermission('branches.management','tasks.view.own','tasks.view.all','tasks.create','tasks.edit.own','tasks.edit.all','tasks.delete','tasks.assign'),getTasks)
route.put('/:taskId',requireAuth,branchScope,requirePermission('branches.management','tasks.edit.own','tasks.edit.all'),updateTask)
route.delete('/:taskId',requireAuth,branchScope,requirePermission('branches.management','tasks.delete'),deleteTask)

export default route