import { createContext, useContext } from 'react'

export const BreadcrumbBarContext = createContext(false)

export const useInBreadcrumbBar = () => useContext(BreadcrumbBarContext)
