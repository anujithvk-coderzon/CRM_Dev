import express from 'express';
import { requireAuth } from '../../middleware/jwt';
import { branchScope } from '../../middleware/branchScope';
import { requirePermission } from '../../middleware/requirePermission';
import { createProject, deleteProject, getProjects, projectPeople, updateProject } from './project.controller';

const router=express.Router()
router.post('/create',requireAuth,branchScope,requirePermission('branches.management','projects.create'),createProject)
router.get('/',requireAuth,branchScope,requirePermission('projects.view.own','projects.view.all','branches.management'),getProjects)
router.get('/people',requireAuth,branchScope,requirePermission('branches.management','projects.create','projects.edit.own','projects.edit.all'),projectPeople)
router.put('/:projectId',requireAuth,branchScope,requirePermission('branches.management','projects.edit.own','projects.edit.all'),updateProject)
router.delete('/:projectId',requireAuth,branchScope,requirePermission('branches.management','projects.delete'),deleteProject)

export default router
