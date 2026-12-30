import express from 'express';
import { requireAuth } from '../../middleware/jwt';
import { branchScope } from '../../middleware/branchScope';
import { requirePermission } from '../../middleware/requirePermission';
import { addProjectMember, removeProjectMember, createProject, deleteProject, getProject, getProjects, projectPeople, updateProject } from './project.controller';

const router=express.Router()

router.post('/create',requireAuth,branchScope,requirePermission('branches.management','projects.create'),createProject)
router.get('/',requireAuth,branchScope,requirePermission('branches.management','projects.view.own','projects.view.all','projects.create','projects.edit.own','projects.edit.all','projects.delete','projects.members'),getProjects)
router.get('/people',requireAuth,branchScope,requirePermission('branches.management','projects.create','projects.edit.own','projects.edit.all','projects.members'),projectPeople)
router.get('/:projectId',requireAuth,branchScope,requirePermission('branches.management','projects.view.own','projects.view.all','projects.create','projects.edit.own','projects.edit.all','projects.delete','projects.members'),getProject)
router.put('/:projectId',requireAuth,branchScope,requirePermission('branches.management','projects.edit.own','projects.edit.all'),updateProject)
router.delete('/:projectId',requireAuth,branchScope,requirePermission('branches.management','projects.delete'),deleteProject)
router.post('/members/add/:projectId/:userId',requireAuth,branchScope,requirePermission('branches.management','projects.members'),addProjectMember)
router.delete('/members/remove/:projectId/:userId',requireAuth,branchScope,requirePermission('branches.management','projects.members'),removeProjectMember)

export default router
